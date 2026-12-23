import { expect, test, type Page } from "@playwright/test";
import {
  estimatedMaxHeartRate,
  nextSimulatedBpm,
  percentOfMax,
  readHeartRate,
} from "../lib/heartRate";
import { createRoom, expectAccessible, openSettings } from "./helpers";

// Builds a Heart Rate Measurement the way a real sensor sends it (see lib/heartRate.ts).
function measurement(bpm: number, sixteenBit = false): DataView {
  const bytes = new DataView(new ArrayBuffer(sixteenBit ? 3 : 2));
  bytes.setUint8(0, sixteenBit ? 0b1 : 0b0);
  if (sixteenBit) bytes.setUint16(1, bpm, true);
  else bytes.setUint8(1, bpm);
  return bytes;
}

test.describe("Heart-rate calculations", () => {
  test("reads a 1-byte heart rate", () => {
    expect(readHeartRate(measurement(72))).toBe(72);
  });

  test("reads a 2-byte heart rate", () => {
    expect(readHeartRate(measurement(260, true))).toBe(260);
  });

  test("Tanaka estimate: 208 − 0.7 × age", () => {
    expect(estimatedMaxHeartRate(80)).toBe(152);
    expect(estimatedMaxHeartRate(65)).toBe(163); // 162.5 rounds up
  });

  test("percentage of the estimated maximum", () => {
    expect(percentOfMax(76, 80)).toBe(50);
  });

  test("the simulator moves gradually towards the target", () => {
    const noWobble = () => 0.5;
    expect(nextSimulatedBpm(70, 100, noWobble)).toBe(80);
  });
});

// Opens the staff page with an age, starts the ride and opens the settings.
async function startRideWithAge(page: Page, code: string, age: string) {
  await page.goto(`/staff/${code}`);
  await page.getByLabel(/Rider’s age/).fill(age);
  await page.getByRole("button", { name: "Start the ride" }).click();
  await openSettings(page);
}

test("staff can show a simulated heart rate with the estimated maximum and the warning", async ({
  page,
  request,
}) => {
  await startRideWithAge(page, await createRoom(request), "80");
  await page.getByLabel("Heart-rate simulator (for testing)").check();
  await page.getByLabel(/Simulated heart rate/).fill("100");

  await expect(page.getByText("Unreliable if on beta-blockers")).toBeVisible();
  await expect(page.getByText(/Estimated maximum/)).toContainText("152 bpm");
  await expect(page.getByText(/^Now: \d+ bpm$/)).toBeVisible();
  await expectAccessible(page);
});

test("shows the heart rate from a Bluetooth sensor", async ({ page, request }) => {
  // A pretend heart-rate strap that sends 88 bpm three times a second.
  await page.addInitScript(() => {
    const characteristic = Object.assign(new EventTarget(), {
      value: null as DataView | null,
      async startNotifications() {
        setInterval(() => {
          const data = new DataView(new ArrayBuffer(2));
          data.setUint8(0, 0); // 1-byte heart rate
          data.setUint8(1, 88);
          characteristic.value = data;
          characteristic.dispatchEvent(new Event("characteristicvaluechanged"));
        }, 300);
        return characteristic;
      },
    });
    const server = {
      connected: true,
      connect: async () => server,
      disconnect: () => (server.connected = false),
      getPrimaryService: async () => ({ getCharacteristic: async () => characteristic }),
    };
    const device = Object.assign(new EventTarget(), { name: "Pretend strap", gatt: server });
    Object.defineProperty(Navigator.prototype, "bluetooth", {
      get: () => ({ requestDevice: async () => device }),
    });
  });
  await startRideWithAge(page, await createRoom(request), "80");

  await page.getByLabel("Bluetooth heart-rate strap").check();
  await page.getByRole("button", { name: "Connect heart-rate sensor" }).click();

  await expect(page.getByText("Connected to Pretend strap.")).toBeVisible();
  await expect(page.getByText("Now: 88 bpm")).toBeVisible();
  await expect(page.getByText(/Estimated maximum/)).toContainText("now 58% of it");
});
