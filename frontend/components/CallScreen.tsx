"use client";

import { useState } from "react";
import VideoView from "@/components/VideoView";
import type { CallStats } from "@/lib/callStats";
import { useVideoCall, type CallStatus, type Role } from "@/lib/useVideoCall";

// The text shown for each call status. Phase 2 will give the rider calmer,
// friendlier wording; for now both roles share these messages.
const STATUS_TEXT: Record<CallStatus, string> = {
  "checking-room": "Looking for the session…",
  "room-not-found": "This session code doesn't exist. Please check the code.",
  "starting-camera": "Starting the camera and microphone…",
  "camera-error":
    "The camera or microphone could not be started. Please allow access in the browser and reload the page.",
  waiting: "Waiting for the other person to join…",
  connecting: "Connecting the video…",
  connected: "Connected",
  disconnected: "The connection was lost. Please reload the page.",
};

const OTHER_PERSON: Record<Role, string> = {
  companion: "rider",
  rider: "companion",
};

type Props = { role: Role; code: string };

// Before the call starts, the person presses "Join". Browsers only allow a
// page to play sound after the person has tapped or clicked on it, so this
// tap makes sure the other person's voice can be heard. (Phase 2 will make
// the rider screen join automatically.)
export default function CallScreen({ role, code }: Props) {
  const [joined, setJoined] = useState(false);

  if (!joined) {
    return (
      <main className="mx-auto flex min-h-screen max-w-xl flex-col items-center justify-center gap-8 px-6 text-center">
        <h1 className="text-3xl font-bold">
          {role === "companion" ? "Companion" : "Rider"} · session {code}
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

  return <Call role={role} code={code} />;
}

// The call itself. It is a separate component so the camera only turns on
// after "Join" was pressed (the hook starts when this component appears).
function Call({ role, code }: Props) {
  const { status, localStream, remoteStream, stats } = useVideoCall(role, code);

  return (
    <main className="relative h-dvh w-full overflow-hidden bg-black text-white">
      {/* The other person's video, as large as possible without cutting anything
          off: a phone held upright sends a tall picture, but a laptop is wide. */}
      <VideoView
        stream={remoteStream}
        label={`Live video from the ${OTHER_PERSON[role]}`}
        showWhole
        className="h-full w-full"
      />

      {/* Our own camera as a small preview in the corner. The front camera is
          mirrored, like a mirror; the back camera is not. */}
      <VideoView
        stream={localStream}
        label="Your own camera"
        muted
        mirrored={role === "rider"}
        className="absolute right-4 bottom-4 w-32 rounded-lg border-2 border-white sm:w-48"
      />

      <div className="absolute top-4 left-4 mr-4 flex flex-col items-start gap-2">
        {/* role="status" makes screen readers announce the text when it changes. */}
        <p role="status" className="rounded-lg bg-black/70 px-4 py-2 text-lg">
          Session {code}: {STATUS_TEXT[status]}
        </p>

        {/* Technical details for testing. Phase 2 removes them from the rider's
            screen, which should stay simple. They are outside role="status" so
            screen readers don't announce them every 2 seconds. */}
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
        Network {stats.roundTripMs ?? "?"} ms · route: {stats.route ?? "?"}
      </p>
    </div>
  );
}
