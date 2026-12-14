import { expect, test } from "@playwright/test";
import {
  nextSimulatedRpm,
  readCrankData,
  sensorRpm,
  START_STATE,
  updateSensorState,
  type SensorState,
} from "../lib/cadence";

// These tests don't open a browser page: they call the functions of
// lib/cadence.ts directly. Playwright can run plain tests like these too, so we
// don't need another test library.

// Builds a CSC Measurement the way a real sensor sends it (see lib/cadence.ts).
function measurement(revolutions: number, eventTime: number, withWheel = false): DataView {
  const bytes = new DataView(new ArrayBuffer(withWheel ? 11 : 5));
  bytes.setUint8(0, withWheel ? 0b11 : 0b10); // flags: crank data, and maybe wheel data
  let offset = 1;
  if (withWheel) {
    bytes.setUint32(1, 123456, true); // total wheel turns: should be skipped
    bytes.setUint16(5, 999, true); // last wheel event time: should be skipped
    offset = 7;
  }
  bytes.setUint16(offset, revolutions, true);
  bytes.setUint16(offset + 2, eventTime, true);
  return bytes;
}

// Feeds several measurements in a row, one second apart, and returns the state.
function feed(...measurements: DataView[]): SensorState {
  let state = START_STATE;
  measurements.forEach((data, index) => {
    state = updateSensorState(state, data, index * 1000);
  });
  return state;
}

test.describe("Bluetooth cadence sensor (CSC Measurement)", () => {
  test("reads the crank data", () => {
    expect(readCrankData(measurement(42, 5000))).toEqual({ revolutions: 42, eventTime: 5000 });
  });

  test("skips the wheel data when both wheel and crank data are present", () => {
    expect(readCrankData(measurement(42, 5000, true))).toEqual({
      revolutions: 42,
      eventTime: 5000,
    });
  });

  test("ignores a measurement with wheel data only", () => {
    const wheelOnly = new DataView(new ArrayBuffer(7));
    wheelOnly.setUint8(0, 0b01);
    expect(readCrankData(wheelOnly)).toBeNull();
    expect(updateSensorState(START_STATE, wheelOnly, 0)).toBe(START_STATE);
  });

  test("one turn in one second (1024 ticks) is 60 rpm", () => {
    const state = feed(measurement(10, 1024), measurement(11, 2048));
    expect(state.rpm).toBe(60);
  });

  test("works with wheel data in the message too", () => {
    const state = feed(measurement(10, 1024, true), measurement(12, 3072, true));
    expect(state.rpm).toBe(60); // 2 turns in 2 seconds
  });

  test("the first measurement alone gives no cadence yet", () => {
    expect(feed(measurement(10, 1024)).rpm).toBe(0);
  });

  test("handles the counters starting again from 0 (rollover)", () => {
    // 65535 -> 1 is 2 turns; 65000 -> 488 is 1024 ticks, one second.
    const state = feed(measurement(65535, 65000), measurement(1, 488));
    expect(state.rpm).toBe(120);
  });

  test("keeps the last value when there is no new pedal turn", () => {
    const state = feed(measurement(10, 1024), measurement(11, 2048), measurement(11, 2048));
    expect(state.rpm).toBe(60);
  });

  test("shows 0 after about 3 seconds without a new pedal turn", () => {
    // The last new turn was seen at 1000 ms (the second measurement).
    const state = feed(measurement(10, 1024), measurement(11, 2048));
    expect(sensorRpm(state, 3000)).toBe(60);
    expect(sensorRpm(state, 4500)).toBe(0);
  });
});

test.describe("Cadence simulator", () => {
  // Always the same "random" number, in the middle: no wobble at all.
  const noWobble = () => 0.5;

  test("moves smoothly towards the target", () => {
    const first = nextSimulatedRpm(0, 60, noWobble);
    expect(first).toBeGreaterThan(0);
    expect(first).toBeLessThan(60); // not in one jump

    let rpm = 0;
    for (let second = 0; second < 20; second++) rpm = nextSimulatedRpm(rpm, 60, noWobble);
    expect(rpm).toBe(60);
  });

  test("wobbles by at most 2 rpm", () => {
    for (const random of [0, 0.25, 0.75, 0.999]) {
      const rpm = nextSimulatedRpm(60, 60, () => random);
      expect(Math.abs(rpm - 60)).toBeLessThanOrEqual(2);
    }
  });

  test("0 stays exactly 0", () => {
    for (const random of [0, 0.5, 0.999]) {
      expect(nextSimulatedRpm(0, 0, () => random)).toBe(0);
    }
  });

  test("glides down to 0 and stays there", () => {
    let rpm = 80;
    const values: number[] = [];
    for (let second = 0; second < 20; second++) {
      rpm = nextSimulatedRpm(rpm, 0);
      values.push(rpm);
    }
    expect(values[0]).toBeGreaterThan(0); // not in one jump
    expect(values.at(-1)).toBe(0);
  });

  test("never goes below 0", () => {
    expect(nextSimulatedRpm(1, 5, () => 0)).toBeGreaterThanOrEqual(0);
  });
});
