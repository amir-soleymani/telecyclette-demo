"use client";

import { useState } from "react";
import VideoView from "@/components/VideoView";
import type { CallStats } from "@/lib/callStats";
import { useVideoCall, type CallStatus } from "@/lib/useVideoCall";

// The text shown for each call status. The rider has calmer wording, in
// RiderScreen.tsx.
const STATUS_TEXT: Record<CallStatus, string> = {
  "checking-room": "Looking for the session…",
  "room-not-found": "This session code doesn't exist. Please check the code.",
  "starting-camera": "Starting the camera and microphone…",
  "camera-error":
    "The camera or microphone could not be started. Please allow access in the browser and reload the page.",
  waiting: "Waiting for the rider to join…",
  connecting: "Connecting the video…",
  connected: "Connected",
  interrupted: "The connection is weak. Trying to get the video back…",
  disconnected: "The connection was lost. Please reload the page.",
  finished: "The ride has finished. Thank you for riding together!",
  // The medical reason stays with staff; the companion only learns it ended early.
  stopped: "Staff have stopped the ride early. The rider is being looked after.",
};

type Props = { code: string };

// Before the call starts, the person presses "Join". Browsers only allow a
// page to play sound after the person has tapped or clicked on it, so this
// tap makes sure the rider's voice can be heard.
export default function CompanionScreen({ code }: Props) {
  const [joined, setJoined] = useState(false);

  if (!joined) {
    return (
      <main className="mx-auto flex min-h-screen max-w-xl flex-col items-center justify-center gap-8 px-6 text-center">
        <h1 className="text-3xl font-bold">
          Companion · session {code}
        </h1>
        <button
          type="button"
          onClick={() => setJoined(true)}
          className="min-h-18 rounded-xl bg-blue-800 px-10 text-2xl font-semibold text-white hover:bg-blue-900 focus-visible:outline-4 focus-visible:outline-offset-4 focus-visible:outline-blue-800"
        >
          Join the ride
        </button>
      </main>
    );
  }

  return <Call code={code} />;
}

// The call itself. It is a separate component so the camera only turns on
// after "Join" was pressed (the hook starts when this component appears).
function Call({ code }: Props) {
  const { status, localStream, remoteStream, stats, cadence } = useVideoCall("companion", code);

  return (
    <main className="relative h-dvh w-full overflow-hidden bg-black text-white">
      {/* The rider's video, as large as possible without cutting anything off. */}
      <VideoView
        stream={remoteStream}
        label="Live video from the rider"
        showWhole
        className="h-full w-full"
      />

      {/* Our own camera as a small preview in the corner. */}
      <VideoView
        stream={localStream}
        label="Your own camera"
        muted
        className="absolute right-4 bottom-4 w-32 rounded-lg border-2 border-white sm:w-48"
      />

      <div className="absolute top-4 left-4 mr-4 flex flex-col items-start gap-2">
        {/* role="status" makes screen readers announce the text when it changes. */}
        <p role="status" className="rounded-lg bg-black/70 px-4 py-2 text-lg">
          Session {code}: {STATUS_TEXT[status]}
        </p>

        {/* The rider's pedaling speed, sent by the staff laptop, so the companion can
            encourage them. Outside role="status": it changes every second, and a
            screen reader announcing it each time would drown everything else. */}
        {cadence !== null && (
          <p className="rounded-lg bg-black/70 px-4 py-2 text-2xl font-semibold">
            Rider&rsquo;s pedaling: <span className="tabular-nums">{cadence}</span> rpm
          </p>
        )}

        {/* Technical details for testing, never shown to the rider. They are outside
            role="status" so screen readers don't announce them every 2 seconds. */}
        {stats && <StatsReadout stats={stats} />}
      </div>
    </main>
  );
}

// The call measurements as small text. "?" means the browser doesn't tell us.
function StatsReadout({ stats }: { stats: CallStats }) {
  return (
    <div className="rounded-lg bg-black/70 px-3 py-2 font-mono text-xs">
      <p>
        Receiving {stats.receivedSize ?? "?"} · {stats.receivedFps ?? "?"} fps ·{" "}
        {stats.receivedKbps ?? "?"} kbps · loss {stats.lossPercent ?? "?"}% · jitter{" "}
        {stats.jitterMs ?? "?"} ms · buffer {stats.bufferMs ?? "?"} ms
      </p>
      <p>
        Sending {stats.sentSize ?? "?"} · {stats.sentFps ?? "?"} fps · {stats.sentKbps ?? "?"} kbps
        · limited by: {stats.limitedBy ?? "?"}
      </p>
      <p>
        Sound loss {stats.audioLossPercent ?? "?"}% · jitter {stats.audioJitterMs ?? "?"} ms ·
        repaired {stats.audioConcealedPercent ?? "?"}% · level {stats.audioLevel ?? "?"}
      </p>
      <p>
        Network {stats.roundTripMs ?? "?"} ms · route: {stats.route ?? "?"}
      </p>
    </div>
  );
}
