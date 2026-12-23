"use client";

import { useState } from "react";
import VideoView from "@/components/VideoView";
import type { CallStats } from "@/lib/callStats";
import { QUALITY_TEXT, type Quality } from "@/lib/connectionQuality";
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
  interrupted: "The connection dropped. Reconnecting by itself…",
  disconnected:
    "This session can't be reached, or it was opened in another tab or device. Reload this page to use it here.",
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
      <main className="mx-auto flex min-h-dvh max-w-xl flex-col items-center justify-center gap-6 px-6 text-center">
        <h1 className="text-4xl font-extrabold">Ready to ride together?</h1>
        <p className="text-xl text-muted">
          Session <span className="font-mono font-bold tracking-widest">{code}</span>
        </p>
        <button
          type="button"
          onClick={() => setJoined(true)}
          className="min-h-18 rounded-2xl bg-brand px-10 text-2xl font-bold text-white hover:bg-brand-dark focus-visible:outline-4 focus-visible:outline-offset-4 focus-visible:outline-brand"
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
  const {
    status,
    ride,
    localStream,
    remoteStream,
    stats,
    quality,
    incomingVideo,
    outgoingVideo,
    simulated,
    cadence,
  } = useVideoCall("companion", code);
  const connected = status === "connected";
  // This component only appears after "Join" was pressed, so we are surely in
  // the browser and can read the page's address.
  const showStats = new URLSearchParams(window.location.search).has("stats");

  const title = ride?.riderName ? `Riding with ${ride.riderName}` : "Riding together";

  return (
    <main className="relative h-dvh w-full overflow-hidden bg-ink text-ink">
      {/* The rider's video fills the whole screen. Everything else sits along the
          top and bottom edges, so nothing covers the rider's face. */}
      <VideoView
        stream={remoteStream}
        label="Live video from the rider"
        className="h-full w-full"
      />

      <div className="absolute inset-x-3 top-3 flex flex-col items-start gap-2">
        <div
          className={`flex w-full flex-wrap items-center justify-between gap-x-4 gap-y-1 ${panel}`}
        >
          {/* role="status" makes screen readers announce the text when it changes. */}
          <p role="status" className={connected ? "text-xl font-extrabold" : "text-lg font-bold"}>
            {connected ? title : STATUS_TEXT[status]}
          </p>
          {/* Only while the call is connected: otherwise the status text says it all. */}
          {connected && quality && <QualityBadge quality={quality} simulated={simulated} />}
        </div>

        {/* Audio-first fallback (videoFallback.ts): say what was turned down, so
            the companion knows why the picture changed and keeps talking. */}
        {connected && outgoingVideo !== "full" && (
          <p className={`text-lg ${panel}`}>
            {outgoingVideo === "off"
              ? "Your video is paused to keep your voice clear. Keep talking: the rider can hear you."
              : "Your video is sent in lower quality because the connection is weak."}
          </p>
        )}
        {connected && incomingVideo === "off" && (
          <p className={`text-lg ${panel}`}>
            The rider&rsquo;s video is paused to keep the sound clear.
          </p>
        )}

        {/* Technical details, only for testing: add ?stats to the page's address.
            Someone riding a bike should have as little as possible to read. They are
            outside role="status" so screen readers don't announce them every 2 seconds. */}
        {showStats && stats && <StatsReadout stats={stats} />}
      </div>

      <div className="absolute inset-x-3 bottom-3 flex items-end justify-between gap-3">
        {/* The rider's pedaling speed, sent by the staff laptop, so the companion can
            encourage them. Outside role="status": it changes every second, and a
            screen reader announcing it each time would drown everything else. */}
        {cadence !== null && (
          <p className={`text-lg leading-tight font-bold ${panel}`}>
            Rider&rsquo;s pedaling:{" "}
            <span className="block text-2xl">
              <span className="text-6xl font-extrabold tabular-nums">{cadence}</span> rpm
            </span>
          </p>
        )}

        {/* Our own camera as a small preview in the corner. */}
        <VideoView
          stream={localStream}
          label="Your own camera"
          muted
          className="ml-auto aspect-3/4 w-24 rounded-2xl border-4 border-card sm:w-36"
        />
      </div>
    </main>
  );
}

// The small cream panels on top of the video. Nearly solid, so the text stays
// easy to read whatever the camera shows behind it.
const panel = "rounded-2xl bg-card/95 px-4 py-2";

// Dot colour for each quality. Amber, not yellow: yellow is hard to see on white.
const DOT_COLOUR: Record<Quality, string> = {
  good: "bg-green-600",
  weak: "bg-amber-500",
  poor: "bg-red-600",
};

// A coloured dot with words next to it. The words matter: colour alone can't
// be seen by colour-blind people or screen readers. Not inside role="status"
// on purpose: a change of colour is not worth interrupting the companion.
function QualityBadge({ quality, simulated }: { quality: Quality; simulated: boolean }) {
  return (
    <p
      data-testid="connection-quality"
      data-quality={quality}
      className="flex items-center gap-2 text-base"
    >
      <span aria-hidden="true" className={`size-4 rounded-full ${DOT_COLOUR[quality]}`} />
      {QUALITY_TEXT[quality]}
      {/* So nobody worries about a bad connection that staff are only pretending. */}
      {simulated && " (simulated by staff)"}
    </p>
  );
}

// The call measurements as small text. "?" means the browser doesn't tell us.
function StatsReadout({ stats }: { stats: CallStats }) {
  return (
    <div className="rounded-2xl bg-card/95 px-3 py-2 font-mono text-xs">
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
