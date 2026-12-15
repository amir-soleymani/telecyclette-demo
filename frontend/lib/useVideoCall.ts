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
  | "interrupted" // the video stopped arriving; the browser keeps trying
  | "disconnected" // the link to our backend was lost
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

// What staff filled in for this session. Both can be empty.
export type Ride = { companionName: string; place: string };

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
  | { type: "offer"; description: RTCSessionDescriptionInit }
  | { type: "answer"; description: RTCSessionDescriptionInit }
  | { type: "ice-candidate"; candidate: RTCIceCandidateInit };

export function useVideoCall(role: Role, code: string) {
  const [status, setStatus] = useState<CallStatus>("checking-room");
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [ride, setRide] = useState<Ride | null>(null);
  const [stats, setStats] = useState<CallStats | null>(null);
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
    let ended = false; // true once staff have ended the ride

    function send(message: SignalMessage) {
      socket?.send(JSON.stringify(message));
    }

    function closePeer() {
      peer?.close();
      peer = null;
      previousTotals = null;
      setRemoteStream(null);
      setStats(null);
    }

    // Measure the call every 2 seconds while it is connected.
    async function measure() {
      const connection = peer;
      if (connection?.connectionState !== "connected") return;
      const result = await readCallStats(connection, previousTotals);
      // The call may have ended or restarted while we were waiting.
      if (stopped || connection !== peer) return;
      previousTotals = result.totals;
      setStats(result.stats);
      // Next.js copies browser messages into the dev server's log, so we can
      // read the numbers from both devices on the laptop.
      if (process.env.NODE_ENV === "development") {
        console.info(`Call stats (${role}): ${JSON.stringify(result.stats)}`);
      }
    }
    const measureTimer = setInterval(() => {
      measure().catch((error) => console.warn("Could not measure the call:", error));
    }, 2000);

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
        if (connection.connectionState === "connected") setStatus("connected");
        if (["disconnected", "failed"].includes(connection.connectionState)) {
          setStatus("interrupted");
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
          // Only the rider receives offers. Reply with an answer.
          const connection = createPeer();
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
        setRide({ companionName: room.companion_name, place: room.place });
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

      // 3. Join the room through the WebSocket.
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

      socket.onclose = () => {
        if (stopped || ended) return;
        closePeer();
        setCadence(null);
        setStatus("disconnected");
      };
    }

    start();

    // Cleanup: hang up, leave the room and switch the camera off.
    return () => {
      stopped = true;
      clearInterval(measureTimer);
      socket?.close();
      peer?.close();
      camera?.getTracks().forEach((track) => track.stop());
    };
  }, [role, code]);

  return { status, localStream, remoteStream, ride, stats, cadence, question, setQuestion };
}
