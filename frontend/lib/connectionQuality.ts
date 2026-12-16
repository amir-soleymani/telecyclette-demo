// Turns the call measurements (see callStats.ts) into one simple answer:
// is the connection good, weak or poor? Staff and the companion see it as a
// green, amber or red dot. The rider never sees it.

import type { CallStats } from "@/lib/callStats";

export type Quality = "good" | "weak" | "poor";

// The limits. They are common rules of thumb for video calls, not clinical
// facts, and we may tune them after testing on real phones.
// - Packet loss: the share of network packets that never arrived. Video and
//   sound are cut into small packets; a few lost ones are repaired, many are not.
// - Round trip: the time for a message to go to the other device and back.
//   Above about half a second, people start talking over each other.
export const LIMITS = {
  weak: { lossPercent: 3, roundTripMs: 300 },
  poor: { lossPercent: 10, roundTripMs: 800 },
};

// How many readings in a row (one every 2 seconds) must agree before the
// colour changes. Without this, one bad second would make the dot flicker.
export const READINGS_TO_CHANGE = 3;

// Rate one measurement. Returns null when the browser gave us no numbers yet
// (for example the very first measurement, which has nothing to compare with).
export function rateReading(stats: CallStats): Quality | null {
  // Use the worse of the video and sound loss. Once video is switched off to
  // save the connection (step 3), only the sound numbers are left.
  const losses = [stats.lossPercent, stats.audioLossPercent].filter(
    (value): value is number => value !== null,
  );
  const loss = losses.length > 0 ? Math.max(...losses) : null;
  const roundTrip = stats.roundTripMs;
  if (loss === null && roundTrip === null) return null;

  const above = (limit: { lossPercent: number; roundTripMs: number }) =>
    (loss !== null && loss > limit.lossPercent) ||
    (roundTrip !== null && roundTrip > limit.roundTripMs);

  if (above(LIMITS.poor)) return "poor";
  if (above(LIMITS.weak)) return "weak";
  return "good";
}

// Decide which colour to show, given the colour shown now and the latest
// readings (oldest first). The very first reading is shown straight away;
// after that, the colour only changes when the last few readings all agree.
export function smoothQuality(current: Quality | null, recent: Quality[]): Quality | null {
  if (current === null) return recent.at(-1) ?? null;
  const last = recent.slice(-READINGS_TO_CHANGE);
  if (last.length === READINGS_TO_CHANGE && last.every((quality) => quality === last[0])) {
    return last[0];
  }
  return current;
}

// Words to show next to the dot. Colour alone is not enough: some people
// can't tell red from green, and screen readers can't see colours at all.
export const QUALITY_TEXT: Record<Quality, string> = {
  good: "Good connection",
  weak: "Weak connection",
  poor: "Poor connection",
};

// A test tool (staff page, "Test tools"): pretend the connection is weak or
// poor, to see what happens without needing a bad network. Only the numbers
// used for the colour are replaced; everything after that works as usual.
export type Simulation = "weak" | "poor";

const SIMULATED_NUMBERS: Record<Simulation, { lossPercent: number; roundTripMs: number }> = {
  weak: { lossPercent: 5, roundTripMs: 400 }, // just above the "weak" limits
  poor: { lossPercent: 20, roundTripMs: 1000 }, // well above the "poor" limits
};

export function simulateStats(stats: CallStats, simulation: Simulation): CallStats {
  const numbers = SIMULATED_NUMBERS[simulation];
  return {
    ...stats,
    lossPercent: numbers.lossPercent,
    audioLossPercent: numbers.lossPercent,
    roundTripMs: numbers.roundTripMs,
  };
}
