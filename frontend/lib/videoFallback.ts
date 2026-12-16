// Audio-first fallback (PLAN.md 4.1, a key design decision).
//
// When the connection gets worse, we protect the voice: for an isolated older
// person, hearing the companion matters more than seeing the picture. So the
// video steps down first, and the sound is never touched:
//   good connection -> "full" video
//   weak connection -> "low" video (smaller picture, less data)
//   poor connection -> "off" (no video at all, only sound)
//
// Each side decides for the video it RECEIVES, because that is the side that
// can measure how well it arrives. It then asks the other side to send more or
// less ("video-level" message). Sending less is easy for the browser: it
// changes the picture it sends without restarting the call.

import type { Quality } from "@/lib/connectionQuality";

export type VideoLevel = "full" | "low" | "off";

// From worst to best, so we can compare levels.
const ORDER: VideoLevel[] = ["off", "low", "full"];
const rank = (level: VideoLevel) => ORDER.indexOf(level);

const LEVEL_FOR: Record<Quality, VideoLevel> = { good: "full", weak: "low", poor: "off" };

// Going back up is slower than going down: the connection must stay better
// for this many readings in a row (10 seconds) before each step up. Without
// this wait ("hysteresis"), a connection on the edge would switch the video
// on and off every few seconds, which is worse than leaving it off.
export const READINGS_TO_RECOVER = 5;

// How much data the "low" picture may use, in bits per second. About a
// quarter of normal: enough to see the road, small enough for a weak network.
export const LOW_VIDEO_BITRATE = 250_000;

// Which video level to ask for now.
// - current: the level we asked for last time
// - quality: the smoothed colour shown now (see connectionQuality.ts)
// - recent: the raw readings since the level last changed, oldest first.
//   "Since the last change" matters: after stepping up from "off" to "low",
//   the good spell must start again before the next step up to "full".
export function nextVideoLevel(
  current: VideoLevel,
  quality: Quality | null,
  recent: Quality[],
): VideoLevel {
  if (quality === null) return current;
  const wanted = LEVEL_FOR[quality];

  // Worse: step down at once. The colour already waited for 3 readings
  // (see connectionQuality.ts), so this is not a passing hiccup.
  if (rank(wanted) < rank(current)) return wanted;

  // Better: step up one level at a time, and only after a longer good spell.
  if (rank(wanted) > rank(current)) {
    const last = recent.slice(-READINGS_TO_RECOVER);
    const allBetter =
      last.length === READINGS_TO_RECOVER &&
      last.every((reading) => rank(LEVEL_FOR[reading]) > rank(current));
    if (allBetter) return ORDER[rank(current) + 1];
  }
  return current;
}
