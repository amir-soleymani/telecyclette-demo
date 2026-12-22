import { expect, test } from "@playwright/test";
import type { CallStats } from "../lib/callStats";
import { rateReading, smoothQuality, type Quality } from "../lib/connectionQuality";
import { createRoom, expectAccessible } from "./helpers";

// The first tests don't open a browser: they only check the rules in
// connectionQuality.ts, so they run in a few milliseconds.

// A measurement where everything is unknown, to fill in only what a test needs.
const EMPTY: CallStats = {
  receivedSize: null,
  receivedFps: null,
  receivedKbps: null,
  lossPercent: null,
  jitterMs: null,
  bufferMs: null,
  sentSize: null,
  sentFps: null,
  sentKbps: null,
  limitedBy: null,
  audioLossPercent: null,
  audioJitterMs: null,
  audioConcealedPercent: null,
  audioLevel: null,
  roundTripMs: null,
  route: null,
};

test("rates one measurement as good, weak or poor", () => {
  expect(rateReading(EMPTY)).toBeNull();
  expect(rateReading({ ...EMPTY, lossPercent: 0, roundTripMs: 40 })).toBe("good");
  expect(rateReading({ ...EMPTY, lossPercent: 5, roundTripMs: 40 })).toBe("weak");
  expect(rateReading({ ...EMPTY, lossPercent: 0, roundTripMs: 400 })).toBe("weak");
  expect(rateReading({ ...EMPTY, lossPercent: 15, roundTripMs: 40 })).toBe("poor");
  expect(rateReading({ ...EMPTY, lossPercent: 0, roundTripMs: 1000 })).toBe("poor");
  // With the video switched off, only the sound numbers are left.
  expect(rateReading({ ...EMPTY, audioLossPercent: 12 })).toBe("poor");
  // The worse of video and sound counts.
  expect(rateReading({ ...EMPTY, lossPercent: 1, audioLossPercent: 4 })).toBe("weak");
});

test("changes colour only when three readings in a row agree", () => {
  const good: Quality = "good";
  expect(smoothQuality(null, [])).toBeNull();
  expect(smoothQuality(null, ["weak"])).toBe("weak"); // the first one is shown at once
  expect(smoothQuality(good, ["good", "poor"])).toBe("good");
  expect(smoothQuality(good, ["poor", "good", "poor"])).toBe("good"); // a flicker
  expect(smoothQuality(good, ["poor", "poor", "poor"])).toBe("poor");
  expect(smoothQuality("poor", ["poor", "good", "good"])).toBe("poor");
  expect(smoothQuality("poor", ["good", "good", "good"])).toBe("good");
});

test("the companion sees the connection quality, the rider doesn't", async ({
  page,
  context,
  request,
}) => {
  const code = await createRoom(request);
  await page.goto(`/rider/${code}`);
  const companion = await context.newPage();
  await companion.goto(`/companion/${code}`);
  await companion.getByRole("button", { name: "Join the ride" }).click();

  // Both browsers run on the same computer here, so the connection is good.
  await expect(companion.getByTestId("connection-quality")).toHaveText("Good connection");
  await expect(page.getByText(/connection/i)).toHaveCount(0);

  // The companion is riding a bike: no technical numbers, unless we ask for them.
  await expect(companion.getByText(/kbps/)).toHaveCount(0);
  await companion.goto(`/companion/${code}?stats`);
  await companion.getByRole("button", { name: "Join the ride" }).click();
  await expect(companion.getByText(/kbps/).first()).toBeVisible();
});

test("staff see how the call is going on both phones", async ({ page, context, request }) => {
  const code = await createRoom(request);
  await page.goto(`/staff/${code}`);
  await expect(page.getByText("Companion's phone: not in the call")).toBeVisible();

  const rider = await context.newPage();
  await rider.goto(`/rider/${code}`);
  const companion = await context.newPage();
  await companion.goto(`/companion/${code}`);
  await companion.getByRole("button", { name: "Join the ride" }).click();

  await expect(page.getByTestId("connection-Companion's phone")).toContainText(
    "Good connection (full video",
  );
  await expect(page.getByTestId("connection-Rider's screen")).toContainText(
    "Good connection (full video",
  );
  await expectAccessible(page);

  // The rider's page is reloaded: staff see it came back once.
  await rider.reload();
  await expect(page.getByTestId("connection-Rider's screen")).toContainText("reconnected 1 time");
});
