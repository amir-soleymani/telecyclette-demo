"use client";
// A custom React "hook": a function that bundles state and side effects so a
// component can use them in one line. This one runs the whole video call.
//
// How a WebRTC call is set up, in plain words:
// 1. Each browser turns on its camera and microphone (getUserMedia).
// 2. Each browser connects to our backend's room (a WebSocket). This is the
//    "signaling" channel: a way to pass notes before the call exists.
// 3. The companion (the caller) writes an "offer": a description of the video
//    and audio it wants to send and how. It sends it through the room.
// 4. The rider replies with an "answer" in the same format.
// 5. Meanwhile, both browsers discover possible network routes to reach each
//    other ("ICE candidates") and send them through the room too.
// 6. The browsers try those routes and the video starts flowing directly
//    between them. Our backend never sees the video.

import { useEffect, useState } from "react";
import { apiUrl, websocketUrl } from "@/lib/api";
import { readCallStats, type CallStats, type Totals } from "@/lib/callStats";
import {
  rateReading,
  READINGS_TO_CHANGE,
  simulateStats,
  smoothQuality,
  type Quality,
  type Simulation,
} from "@/lib/connectionQuality";
import {
  LOW_VIDEO_BITRATE,
  nextVideoLevel,
  READINGS_TO_RECOVER,
  type VideoLevel,
} from "@/lib/videoFallback";
import type { MoodMoment } from "@/lib/mood";

// The two people in the video call.
export type Role = "companion" | "rider";
// Everyone who can be in the room. Staff only send the cadence (see useStaffRoom.ts).
type RoomRole = Role | "staff";

// The person at the other end of the call.
const PARTNER: Record<Role, Role> = { companion: "rider", rider: "companion" };

export type CallStatus =
  | "checking-room"
  | "room-not-found"
  | "starting-camera"
  | "camera-error"
  | "waiting" // in the room, the other person isn't there yet
  | "connecting" // both are in the room, the video call is being set up
  | "connected"
  | "interrupted" // the call or the link to our backend dropped; we keep trying by ourselves
  | "disconnected" // the backend can't be reached, or this page was replaced by another one
  | "finished" // staff ended the ride normally
  | "stopped"; // staff stopped the ride early (a red flag)

// STUN server: a free public service that tells a browser its own public
// internet address, so it can share it with the other browser. It is enough
// on most home and office Wi-Fi. Real-world networks also need a TURN server,
// which relays the video when a direct route is impossible (see README).
const ICE_SERVERS: RTCIceServer[] = [{ urls: "stun:stun.l.google.com:19302" }];

// Ask for HD video. Without this, browsers usually pick a blurry 640x480.
// During the call, the browser still lowers the quality if the network is slow.
const HD_VIDEO: MediaTrackConstraints = {
  width: { ideal: 1280 },
  height: { ideal: 720 },
  frameRate: { ideal: 30 },
};

// The rider's camera uses a smaller picture on purpose. On a weak connection the
// two videos can compete for the same space, and the road view matters most.
const SMALL_VIDEO: MediaTrackConstraints = {
  width: { ideal: 640 },
  height: { ideal: 360 },
  frameRate: { ideal: 30 },
};

// What each role sends. The companion films the road with the back camera
// ("environment"), the rider uses the front camera ("user").
// "ideal" means: use it if the device has one, otherwise any camera is fine.
const MEDIA: Record<Role, MediaStreamConstraints> = {
  companion: { video: { ...HD_VIDEO, facingMode: { ideal: "environment" } }, audio: true },
  rider: { video: { ...SMALL_VIDEO, facingMode: { ideal: "user" } }, audio: true },
};

// Automatic reconnect (all times in milliseconds).
// If the link to the backend drops, wait a little and try again, waiting
// longer each time ("backoff") so a struggling network or server isn't flooded:
// 1 s, 2 s, 4 s, 8 s, then every 10 s, for as long as it takes.
export function reconnectDelay(attempt: number): number {
  return Math.min(1000 * 2 ** attempt, 10_000);
}
// If the call itself drops, the browser often repairs it alone within a few
// seconds. We give it this long before stepping in.
const CALL_REPAIR_WAIT = 4000;
// After each repair attempt, how long to wait before trying the next one.
const CALL_RETRY_WAIT = 10_000;
// The backend closes a connection with this code when the same role opened the
// session somewhere else (another tab or device). Then we must not reconnect,
// or the two pages would keep pushing each other out. Codes 4000-4999 are free
// for apps to use; the backend uses the same number (REPLACED_CLOSE_CODE in rooms.py).
const REPLACED_CLOSE_CODE = 4000;

// What staff filled in for this session. Each can be empty.
export type Ride = { companionName: string; place: string; riderName: string };

// The questions the backend can show on the rider's screen.
export type RiderQuestion = { type: "ask-mood"; moment: MoodMoment } | { type: "ask-exertion" };

// The messages that travel through the room.
type SignalMessage =
  | { type: "welcome"; others: RoomRole[] }
  | { type: "peer-joined"; role: RoomRole }
  | { type: "peer-left"; role: RoomRole }
  | { type: "cadence"; rpm: number } // from staff: the rider's pedaling speed
  | RiderQuestion // from the backend: show a question on the rider's screen
  | { type: "close-question" } // from the backend: take the question away
  | { type: "ride-ended"; early: boolean } // from the backend: staff ended the ride
  | { type: "video-level"; level: VideoLevel } // "please send me this much video" (videoFallback.ts)
  // To the backend only, every 2 seconds: how the call is going (backend/app/connection.py).
  | {
      type: "connection-report";
      quality: Quality;
      video: VideoLevel;
      round_trip_ms: number | null;
      loss_percent: number | null;
      simulated: boolean;
    }
  // From staff's test tools: pretend the connection is weak or poor (null: stop
  // pretending), or cut the link to the backend once ("drop").
  | { type: "simulate"; condition: Simulation | null | "drop" }
  // restart: true means "same call, new network route" (an ICE restart).
  | { type: "offer"; description: RTCSessionDescriptionInit; restart?: boolean }
  | { type: "answer"; description: RTCSessionDescriptionInit }
  | { type: "ice-candidate"; candidate: RTCIceCandidateInit };

export function useVideoCall(role: Role, code: string) {
  const [status, setStatus] = useState<CallStatus>("checking-room");
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [ride, setRide] = useState<Ride | null>(null);
  const [stats, setStats] = useState<CallStats | null>(null);
  // Green, amber or red (see connectionQuality.ts), or null before we know.
  const [quality, setQuality] = useState<Quality | null>(null);
  // How much video we asked the other person to send us, and how much they
  // asked us to send them (see videoFallback.ts).
  const [incomingVideo, setIncomingVideo] = useState<VideoLevel>("full");
  const [outgoingVideo, setOutgoingVideo] = useState<VideoLevel>("full");
  // True while staff are simulating a bad connection (test tools).
  const [simulated, setSimulated] = useState(false);
  // The rider's pedaling speed in rpm, or null when staff aren't sending it.
  const [cadence, setCadence] = useState<number | null>(null);
  // The question the rider should see now, or null.
  const [question, setQuestion] = useState<RiderQuestion | null>(null);

  // useEffect runs this once when the call screen appears. The function it
  // returns at the end runs when the screen goes away, to clean everything up.
  useEffect(() => {
    let stopped = false; // true once the screen has closed: ignore late events
    let socket: WebSocket | null = null;
    let peer: RTCPeerConnection | null = null;
    let camera: MediaStream | null = null;
    let previousTotals: Totals | null = null; // from the last measurement
    let readings: Quality[] = []; // the latest quality readings, oldest first
    let shownQuality: Quality | null = null; // the colour shown now
    let incomingLevel: VideoLevel = "full"; // the video level we asked for
    let levelReadings: Quality[] = []; // readings since that level last changed
    let ended = false; // true once staff have ended the ride
    let reconnectAttempt = 0; // how many times in a row we tried to reach the backend
    let reconnectTimer: ReturnType<typeof setTimeout> | undefined;
    let repairTimer: ReturnType<typeof setTimeout> | undefined; // see repairCall()
    let routeRestartTried = false; // see repairCall()
    let simulation: Simulation | null = null; // a pretend bad connection, from staff

    function send(message: SignalMessage) {
      // Messages sent while the link is down are lost. That is fine: after
      // reconnecting, the call is set up again from the start.
      if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
    }

    function stopRepairing() {
      clearTimeout(repairTimer);
      repairTimer = undefined;
      routeRestartTried = false;
    }

    // Try to repair the call in "delay" milliseconds, unless already planned.
    // Only the companion does this: it is the one who calls, so it is also the
    // one who calls back. The rider never has to do anything.
    function repairLater(delay: number) {
      if (role !== "companion" || repairTimer !== undefined) return;
      repairTimer = setTimeout(() => {
        repairTimer = undefined;
        repairCall().catch((error) => console.warn("Could not repair the call:", error));
      }, delay);
    }

    // Two ways to repair a call, gentle one first:
    // 1. ICE restart: keep the same call, but look for a new network route
    //    (for example the phone moved from Wi-Fi to mobile data).
    // 2. If that didn't work, hang up and call again from the start.
    // We keep alternating between the two every 10 seconds until it works.
    async function repairCall() {
      const connection = peer;
      if (stopped || ended || !connection || connection.connectionState === "connected") return;
      if (!routeRestartTried && connection.signalingState === "stable") {
        routeRestartTried = true;
        const offer = await connection.createOffer({ iceRestart: true });
        if (connection !== peer) return; // replaced while we were waiting
        await connection.setLocalDescription(offer);
        send({ type: "offer", description: connection.localDescription!.toJSON(), restart: true });
      } else {
        await sendOffer(); // a brand-new call
      }
      repairLater(CALL_RETRY_WAIT);
    }

    function closePeer() {
      stopRepairing();
      peer?.close();
      peer = null;
      previousTotals = null;
      readings = [];
      shownQuality = null;
      // A new call always starts with full video, on both sides.
      incomingLevel = "full";
      levelReadings = [];
      setRemoteStream(null);
      setStats(null);
      setQuality(null);
      setIncomingVideo("full");
      setOutgoingVideo("full");
    }

    // Measure the call every 2 seconds while it is connected.
    async function measure() {
      const connection = peer;
      if (connection?.connectionState !== "connected") return;
      const result = await readCallStats(connection, previousTotals);
      // The call may have ended or restarted while we were waiting.
      if (stopped || connection !== peer) return;
      previousTotals = result.totals;
      setStats(result.stats); // the readout always shows the real numbers

      // During a simulation, the colour is decided from pretend numbers.
      const measured = simulation ? simulateStats(result.stats, simulation) : result.stats;

      // Rate this reading, keep only the last few, and decide the colour.
      const reading = rateReading(measured);
      if (reading) readings = [...readings, reading].slice(-READINGS_TO_CHANGE);
      shownQuality = smoothQuality(shownQuality, readings);
      setQuality(shownQuality);

      // Audio-first fallback: decide how much video to ask the other side for.
      if (reading) levelReadings = [...levelReadings, reading].slice(-READINGS_TO_RECOVER);
      const level = nextVideoLevel(incomingLevel, shownQuality, levelReadings);
      if (level !== incomingLevel) {
        incomingLevel = level;
        levelReadings = []; // the next step up needs a fresh good spell
        setIncomingVideo(level);
        send({ type: "video-level", level });
      }

      // Tell the backend, so staff can see it and it is saved for the report.
      if (shownQuality) {
        const losses = [measured.lossPercent, measured.audioLossPercent].filter(
          (value) => value !== null,
        );
        send({
          type: "connection-report",
          quality: shownQuality,
          video: incomingLevel,
          round_trip_ms: measured.roundTripMs,
          loss_percent: losses.length > 0 ? Math.max(...losses) : null,
          simulated: simulation !== null,
        });
      }
      // Next.js copies browser messages into the dev server's log, so we can
      // read the numbers from both devices on the laptop.
      if (process.env.NODE_ENV === "development") {
        console.info(`Call stats (${role}): ${JSON.stringify(result.stats)}`);
      }
    }
    const measureTimer = setInterval(() => {
      measure().catch((error) => console.warn("Could not measure the call:", error));
    }, 2000);

    // The other side asked us to send more or less video. We change the
    // picture we send without touching the sound, and without restarting the
    // call. An "encoding" is the browser's setting for how it sends a track:
    // - active: false stops sending video completely
    // - scaleResolutionDownBy: 2 sends half the width and half the height
    // - maxBitrate: the most data per second the video may use
    async function sendVideoLevel(level: VideoLevel) {
      const connection = peer;
      const sender = connection?.getSenders().find((s) => s.track?.kind === "video");
      if (!sender) return;
      const parameters = sender.getParameters();
      const encoding = parameters.encodings?.[0];
      if (!encoding) return; // the call isn't fully set up yet
      encoding.active = level !== "off";
      encoding.scaleResolutionDownBy = level === "low" ? 2 : 1;
      if (level === "low") encoding.maxBitrate = LOW_VIDEO_BITRATE;
      else delete encoding.maxBitrate; // no limit: the browser decides
      await sender.setParameters(parameters);
      if (connection === peer) setOutgoingVideo(level);
    }

    // RTCPeerConnection is the browser's built-in object for a WebRTC call.
    // We make a fresh one for every new call attempt.
    function createPeer(): RTCPeerConnection {
      closePeer();
      const connection = new RTCPeerConnection({ iceServers: ICE_SERVERS });

      // Send our camera and microphone tracks to the other side.
      for (const track of camera!.getTracks()) {
        connection.addTrack(track, camera!);
      }

      // Each time the browser finds a possible network route, pass it on.
      connection.onicecandidate = (event) => {
        if (event.candidate) {
          send({ type: "ice-candidate", candidate: event.candidate.toJSON() });
        }
      };

      // The other side's video and audio arrive here.
      connection.ontrack = (event) => {
        setRemoteStream(event.streams[0]);
      };

      connection.onconnectionstatechange = () => {
        if (connection !== peer) return; // an old call that we already replaced
        if (connection.connectionState === "connected") {
          setStatus("connected");
          stopRepairing(); // it worked
        }
        // "disconnected" often heals by itself, so wait a few seconds first.
        // "failed" means the browser gave up: repair at once.
        if (connection.connectionState === "disconnected") {
          setStatus("interrupted");
          repairLater(CALL_REPAIR_WAIT);
        }
        if (connection.connectionState === "failed") {
          setStatus("interrupted");
          stopRepairing();
          repairLater(0);
        }
      };

      peer = connection;
      return connection;
    }

    // Only the companion calls this: it starts the call by sending an offer.
    async function sendOffer() {
      const connection = createPeer();
      await connection.setLocalDescription(await connection.createOffer());
      send({ type: "offer", description: connection.localDescription!.toJSON() });
    }

    const partner = PARTNER[role];

    async function handleMessage(message: SignalMessage) {
      // After the end, only questions still matter (the mood question "after").
      const isQuestion = ["ask-mood", "close-question"].includes(message.type);
      if (ended && !isQuestion) return;

      switch (message.type) {
        case "welcome":
          reconnectAttempt = 0; // we are back in the room
          // We just joined the room. Is the other person already here?
          // (Staff may be here too, but they are not part of the call.)
          if (message.others.includes(partner)) {
            setStatus("connecting");
            if (role === "companion") await sendOffer();
          } else {
            setStatus("waiting");
          }
          break;

        case "peer-joined":
          // Staff arriving must not disturb the call.
          if (message.role !== partner) break;
          // The other person arrived (or reloaded their page): start over.
          setStatus("connecting");
          if (role === "companion") await sendOffer();
          else closePeer(); // the rider waits for the companion's offer
          break;

        case "peer-left":
          if (message.role === "staff") {
            setCadence(null); // nobody is sending the cadence any more
            break;
          }
          if (message.role !== partner) break;
          closePeer();
          setStatus("waiting");
          break;

        case "cadence":
          setCadence(message.rpm);
          break;

        case "video-level":
          await sendVideoLevel(message.level);
          break;

        case "simulate":
          if (message.condition === "drop") {
            // Cut our own link, as if the Wi-Fi dropped. socket.onclose then
            // reconnects, exactly as after a real drop.
            socket?.close();
          } else {
            simulation = message.condition;
            setSimulated(simulation !== null);
          }
          break;

        case "ask-mood":
        case "ask-exertion":
          setQuestion(message);
          break;

        case "close-question":
          setQuestion(null);
          break;

        case "ride-ended":
          // Hang up calmly and switch the camera and microphone off. The
          // WebSocket stays open, so the rider can still get the last question.
          ended = true;
          closePeer();
          camera?.getTracks().forEach((track) => track.stop());
          setLocalStream(null);
          setCadence(null);
          setStatus(message.early ? "stopped" : "finished");
          break;

        case "offer": {
          // Only the rider receives offers. Reply with an answer. For an ICE
          // restart we keep the same call; otherwise we start a fresh one.
          const connection = message.restart && peer ? peer : createPeer();
          await connection.setRemoteDescription(message.description);
          await connection.setLocalDescription(await connection.createAnswer());
          send({ type: "answer", description: connection.localDescription!.toJSON() });
          break;
        }

        case "answer":
          await peer?.setRemoteDescription(message.description);
          break;

        case "ice-candidate":
          await peer?.addIceCandidate(message.candidate);
          break;
      }
    }

    async function start() {
      // 1. Check the room exists before asking for the camera.
      try {
        const response = await fetch(`${apiUrl()}/rooms/${code}`);
        if (stopped) return;
        if (!response.ok) {
          setStatus("room-not-found");
          return;
        }
        const room = await response.json();
        if (stopped) return;
        setRide({
          companionName: room.companion_name,
          place: room.place,
          riderName: room.rider_name,
        });
        // The ride has already ended (e.g. the page was reloaded): no camera, no call.
        if (room.ride?.ended_at) {
          setStatus(room.ride.stop_reason === "finished" ? "finished" : "stopped");
          return;
        }
      } catch {
        if (!stopped) setStatus("disconnected");
        return;
      }

      // 2. Turn on the camera and microphone. The browser asks for permission.
      setStatus("starting-camera");
      try {
        camera = await navigator.mediaDevices.getUserMedia(MEDIA[role]);
      } catch {
        if (!stopped) setStatus("camera-error");
        return;
      }
      if (stopped) {
        camera.getTracks().forEach((track) => track.stop());
        return;
      }
      setLocalStream(camera);

      // 3. Join the room.
      openSocket();
    }

    // Join the room through the WebSocket (again, after a lost link).
    function openSocket() {
      socket = new WebSocket(`${websocketUrl()}/rooms/${code}/ws?role=${role}`);

      // Messages are handled strictly one after another (a "queue" of
      // promises). Without this, an ICE candidate could be processed while
      // the offer before it is still half-done, and the browser would refuse it.
      let queue = Promise.resolve();
      socket.onmessage = (event) => {
        const message: SignalMessage = JSON.parse(event.data);
        queue = queue
          .then(() => handleMessage(message))
          .catch((error) => console.error("Signaling error:", error));
      };

      socket.onclose = (event) => {
        if (stopped || ended) return;
        // The call is set up again from the start once we are back in the room.
        closePeer();
        setCadence(null);
        if (event.code === REPLACED_CLOSE_CODE) {
          setStatus("disconnected"); // opened somewhere else: don't fight over it
          return;
        }
        setStatus("interrupted");
        reconnectTimer = setTimeout(reconnect, reconnectDelay(reconnectAttempt));
        reconnectAttempt += 1;
      };
    }

    // Before joining again, check the room still exists and the ride hasn't
    // ended while we were away. The backend keeps rooms in memory, so after a
    // backend restart the room is gone.
    async function reconnect() {
      try {
        const response = await fetch(`${apiUrl()}/rooms/${code}`);
        if (stopped) return;
        if (response.status === 404) {
          setStatus("room-not-found");
          return;
        }
        if (!response.ok) throw new Error(`status ${response.status}`);
        const room = await response.json();
        if (stopped) return;
        if (room.ride?.ended_at) {
          ended = true;
          camera?.getTracks().forEach((track) => track.stop());
          setLocalStream(null);
          setStatus(room.ride.stop_reason === "finished" ? "finished" : "stopped");
          return;
        }
      } catch {
        // Still can't reach the backend: try again a bit later.
        if (stopped) return;
        reconnectTimer = setTimeout(reconnect, reconnectDelay(reconnectAttempt));
        reconnectAttempt += 1;
        return;
      }
      openSocket();
    }

    start();

    // Cleanup: hang up, leave the room and switch the camera off.
    return () => {
      stopped = true;
      clearInterval(measureTimer);
      clearTimeout(reconnectTimer);
      stopRepairing();
      socket?.close();
      peer?.close();
      camera?.getTracks().forEach((track) => track.stop());
    };
  }, [role, code]);

  return {
    status,
    localStream,
    remoteStream,
    ride,
    stats,
    quality,
    incomingVideo,
    outgoingVideo,
    simulated,
    cadence,
    question,
    setQuestion,
  };
}
