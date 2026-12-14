// Cadence: how fast the rider pedals, in "rpm" (revolutions per minute, how
// many full turns of the pedals in one minute). Gentle cycling is about 40–70.
//
// This file only has "pure" functions: they get everything they need as
// arguments and return a result, without timers, network or screen. That makes
// them easy to test (e2e/cadence.spec.ts).

// ---------------------------------------------------------------------------
// 1. The simulator, for testing without a real sensor.
// ---------------------------------------------------------------------------

// How much of the way to the target the simulated value moves at each step.
// 0.4 means "40% closer each second", so it changes smoothly, like real legs.
const SMOOTHING = 0.4;
// Real pedaling is never perfectly even: add up to ±2 rpm of random wobble.
const NOISE_RPM = 2;

// The next simulated cadence, one second after `current`.
// `random` is a function giving a number from 0 to 1. It is Math.random by
// default; tests pass a fixed one so the result is always the same.
export function nextSimulatedRpm(
  current: number,
  target: number,
  random: () => number = Math.random,
): number {
  // Close to the target: jump the last bit. Without this, rounding to whole
  // numbers could leave it stuck just below (59.4 rounds back to 59).
  const closeEnough = Math.abs(target - current) <= 1;
  const next = closeEnough ? target : current + (target - current) * SMOOTHING;

  // Stopping: glide down to 0, then stay exactly 0 (no wobble when still).
  if (target === 0) {
    return next < 1 ? 0 : Math.round(next);
  }

  // random() * 2 - 1 is a number from -1 to 1.
  const noise = (random() * 2 - 1) * NOISE_RPM;
  return Math.max(0, Math.round(next + noise));
}

// ---------------------------------------------------------------------------
// 2. A real Bluetooth cadence sensor.
// ---------------------------------------------------------------------------
//
// Bluetooth Low Energy devices describe their data with "GATT": a device offers
// "services" (groups of features), and each service has "characteristics"
// (single values). Each has a standard number. Cadence sensors use:
//   - service 0x1816, "Cycling Speed and Cadence" (CSC)
//   - characteristic 0x2A5B, "CSC Measurement": the sensor sends it to us
//     ("notifies") each time it has news.
// (0x... means the number is written in hexadecimal.)
//
// A CSC Measurement is a few bytes:
//   byte 0      "flags": bit 0 = wheel data is included, bit 1 = crank data is included
//   if wheel:   4 bytes total wheel turns + 2 bytes time of the last wheel turn (we skip them)
//   if crank:   2 bytes total crank turns + 2 bytes time of the last crank turn
// The crank is the arm the pedal is on: one crank turn = one pedal turn.
// Times are in 1/1024 of a second. Numbers are "little-endian" (smallest byte
// first), which is why we pass `true` to getUint16 below.
//
// The sensor does not send rpm. It sends counters, and we work out the speed
// from how much they grew between two messages.

export const CSC_SERVICE = 0x1816;
export const CSC_MEASUREMENT = 0x2a5b;

const WHEEL_DATA_PRESENT = 0b01; // bit 0 of the flags
const CRANK_DATA_PRESENT = 0b10; // bit 1 of the flags

export type CrankReading = {
  revolutions: number; // total crank turns since the sensor started (0–65535)
  eventTime: number; // when the last turn happened, in 1/1024 s (0–65535)
};

// Reads the crank part of one CSC Measurement. null if it has no crank data
// (for example a sensor on the wheel that only measures speed).
export function readCrankData(data: DataView): CrankReading | null {
  const flags = data.getUint8(0);
  if ((flags & CRANK_DATA_PRESENT) === 0) return null;

  let offset = 1; // the crank data starts after the flags byte...
  if (flags & WHEEL_DATA_PRESENT) offset += 6; // ...and after the wheel data, if present

  return {
    revolutions: data.getUint16(offset, true),
    eventTime: data.getUint16(offset + 2, true),
  };
}

// The counters only have 16 bits, so after 65535 they start again from 0
// ("rollover"). Adding 65536 before % 65536 gives the right difference anyway:
// from 65530 to 4 is (4 - 65530 + 65536) % 65536 = 10.
function difference16(newer: number, older: number): number {
  return (newer - older + 65536) % 65536;
}

// After this long without a new pedal turn, we say the rider has stopped.
export const STOPPED_AFTER_MS = 3000;

// What we remember between two sensor messages.
export type SensorState = {
  last: CrankReading | null; // the previous message's crank data
  rpm: number; // the latest cadence we worked out
  lastTurnAt: number; // when (our clock, in ms) we last saw a new pedal turn
};

export const START_STATE: SensorState = { last: null, rpm: 0, lastTurnAt: 0 };

// Takes the remembered state and a new sensor message, and returns the new
// state. `now` is the current time in milliseconds (Date.now()).
export function updateSensorState(state: SensorState, data: DataView, now: number): SensorState {
  const reading = readCrankData(data);
  if (reading === null) return state;

  // The very first message: nothing to compare with yet.
  if (state.last === null) return { ...state, last: reading };

  const turns = difference16(reading.revolutions, state.last.revolutions);
  const ticks = difference16(reading.eventTime, state.last.eventTime);

  // Same event time: no new pedal turn since the last message. Keep the value.
  if (ticks === 0 || turns === 0) return { ...state, last: reading };

  // turns in (ticks / 1024) seconds -> turns per minute.
  const seconds = ticks / 1024;
  const rpm = Math.round((turns / seconds) * 60);
  return { last: reading, rpm, lastTurnAt: now };
}

// The cadence to show right now: 0 if no new pedal turn for a few seconds.
// (Some sensors keep repeating their last values when the pedals stop, others
// go quiet. Either way the shown value drops to 0.)
export function sensorRpm(state: SensorState, now: number): number {
  return now - state.lastTurnAt > STOPPED_AFTER_MS ? 0 : state.rpm;
}
