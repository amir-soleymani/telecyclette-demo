// Heart rate, in "bpm" (beats per minute). Pure functions only, like
// lib/cadence.ts, so they are easy to test (e2e/heartRate.spec.ts).
//
// Important (PLAN.md 4.3): heart rate is supporting information only. Many
// older adults take beta-blockers, which keep the heart rate artificially low,
// so a "normal looking" number can hide hard work. Perceived exertion (the
// rider's own answer) stays the main signal, and heart rate never raises an alert.

// ---------------------------------------------------------------------------
// 1. A real Bluetooth heart-rate sensor (chest strap or arm band).
// ---------------------------------------------------------------------------
//   - service 0x180D, "Heart Rate"
//   - characteristic 0x2A37, "Heart Rate Measurement", sent on each beat or each second
// Byte 0 holds "flags". Bit 0 says how big the number is:
//   0 -> the heart rate is 1 byte (0–255) in byte 1
//   1 -> the heart rate is 2 bytes in bytes 1–2 (little-endian, smallest byte first)
// Other bits describe optional extras (energy, beat-to-beat intervals) that we don't use.

export const HEART_RATE_SERVICE = 0x180d;
export const HEART_RATE_MEASUREMENT = 0x2a37;

const SIXTEEN_BIT_VALUE = 0b1; // bit 0 of the flags

export function readHeartRate(data: DataView): number {
  const flags = data.getUint8(0);
  return flags & SIXTEEN_BIT_VALUE ? data.getUint16(1, true) : data.getUint8(1);
}

// ---------------------------------------------------------------------------
// 2. The estimated maximum heart rate.
// ---------------------------------------------------------------------------
// Tanaka formula: 208 − 0.7 × age. It was made from healthy adults and is only
// an estimate; it is unreliable for people on beta-blockers or similar medicines.
export function estimatedMaxHeartRate(age: number): number {
  return Math.round(208 - 0.7 * age);
}

// What share of the estimated maximum the current heart rate is, e.g. 62 (%).
export function percentOfMax(bpm: number, age: number): number {
  return Math.round((bpm / estimatedMaxHeartRate(age)) * 100);
}

// ---------------------------------------------------------------------------
// 3. The simulator, for testing without a sensor.
// ---------------------------------------------------------------------------
// Moves a third of the way to the target each second (a heart speeds up and
// slows down gradually), with ±1 bpm of random wobble.
export function nextSimulatedBpm(
  current: number,
  target: number,
  random: () => number = Math.random,
): number {
  const next = current + (target - current) / 3;
  const noise = random() * 2 - 1;
  return Math.round(next + noise);
}
