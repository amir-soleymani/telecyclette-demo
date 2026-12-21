import { QUALITY_TEXT, type Quality } from "@/lib/connectionQuality";
import type { VideoLevel } from "@/lib/videoFallback";

// The latest connection report from one phone (backend/app/connection.py).
export type ConnectionReport = {
  quality: Quality;
  video: VideoLevel; // how much video this phone is receiving
  round_trip_ms: number | null;
  loss_percent: number | null;
  rejoins: number; // how many times it joined again after a lost link or reload
  simulated: boolean; // true while staff pretend the connection is bad
};

// null: that phone isn't in the call right now.
export type RoomConnection = {
  companion: ConnectionReport | null;
  rider: ConnectionReport | null;
};

const DOT_COLOUR: Record<Quality, string> = {
  good: "bg-green-600",
  weak: "bg-amber-500",
  poor: "bg-red-600",
};

const VIDEO_TEXT: Record<VideoLevel, string> = {
  full: "full video",
  low: "lower-quality video",
  off: "video paused, sound only",
};

// For staff: how the call is going on each phone. Each phone judges what it
// receives, so the two lines can differ (for example, only one phone is on
// weak Wi-Fi). The rider never sees any of this.
export default function ConnectionPanel({ connection }: { connection: RoomConnection }) {
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-lg font-extrabold">Call connection</h3>
      <ul className="flex flex-col gap-1 text-base">
        <Line who="Companion's phone" report={connection.companion} />
        <Line who="Rider's screen" report={connection.rider} />
      </ul>
    </div>
  );
}

function Line({ who, report }: { who: string; report: ConnectionReport | null }) {
  if (!report) {
    return (
      <li>
        {who}: <span className="text-muted">not in the call</span>
      </li>
    );
  }
  const details = [
    VIDEO_TEXT[report.video],
    report.round_trip_ms !== null && `delay ${report.round_trip_ms} ms`,
    report.simulated && "simulated",
    report.rejoins > 0 &&
      `reconnected ${report.rejoins} ${report.rejoins === 1 ? "time" : "times"}`,
  ].filter(Boolean);

  return (
    <li className="flex flex-wrap items-center gap-2" data-testid={`connection-${who}`}>
      {/* {" "} adds the spaces that screen readers (and copy-paste) need
          between the parts; the flex layout alone only adds visual gaps. */}
      {who}: {/* The word next to the dot matters: colour alone isn't enough. */}
      <span aria-hidden="true" className={`size-4 rounded-full ${DOT_COLOUR[report.quality]}`} />
      <strong>{QUALITY_TEXT[report.quality]}</strong> <span>({details.join(", ")})</span>
    </li>
  );
}
