import { expect, test } from "@playwright/test";
import type { Quality } from "../lib/connectionQuality";
import { nextVideoLevel } from "../lib/videoFallback";
import { createRoom, expectAccessibleForRider } from "./helpers";

// Rules only, no browser.
test("steps the video down at once and back up slowly", () => {
  const good: Quality[] = ["good", "good", "good", "good", "good"];
  // Down: straight to the level that fits the colour shown.
  expect(nextVideoLevel("full", "weak", [])).toBe("low");
  expect(nextVideoLevel("full", "poor", [])).toBe("off");
  expect(nextVideoLevel("low", "poor", [])).toBe("off");
  // Up: only after 5 better readings in a row, and one level at a time.
  expect(nextVideoLevel("off", "good", ["good", "good", "good"])).toBe("off");
  expect(nextVideoLevel("off", "good", ["good", "good", "poor", "good", "good"])).toBe("off");
  expect(nextVideoLevel("off", "good", good)).toBe("low");
  expect(nextVideoLevel("low", "good", good)).toBe("full");
  // Weak readings are better than "off", but not good enough for "full".
  expect(nextVideoLevel("off", "weak", ["weak", "weak", "weak", "weak", "weak"])).toBe("low");
  expect(nextVideoLevel("low", "weak", good)).toBe("low");
  // Nothing measured yet: no change.
  expect(nextVideoLevel("full", null, [])).toBe("full");
});

test("on a poor connection the rider keeps the voice and sees who is with them", async ({
  page,
  context,
  request,
}) => {
  test.setTimeout(90_000);
  // Make the rider's browser report heavy packet loss while window.badLink is
  // true. We can't make a real network bad inside a test, so we change the
  // numbers the browser reports (getStats) before our code reads them.
  await page.addInitScript(() => {
    const flag = window as unknown as { badLink: boolean };
    flag.badLink = false;
    let extraLost = 0;
    const realGetStats = RTCPeerConnection.prototype.getStats;
    RTCPeerConnection.prototype.getStats = async function (
      this: RTCPeerConnection,
      ...args: [MediaStreamTrack?]
    ) {
      const report = await realGetStats.apply(this, args);
      if (!flag.badLink) return report;
      extraLost += 1000; // far more lost packets than arrived: very poor
      const changed = new Map();
      report.forEach((entry, id) =>
        changed.set(
          id,
          entry.type === "inbound-rtp"
            ? { ...entry, packetsLost: (entry.packetsLost ?? 0) + extraLost }
            : entry,
        ),
      );
      return changed as unknown as RTCStatsReport;
    } as typeof realGetStats;
  });

  const code = await createRoom(request);
  await page.goto(`/rider/${code}`);
  const companion = await context.newPage();
  await companion.goto(`/companion/${code}`);
  await companion.getByRole("button", { name: "Join the ride" }).click();
  await expect(page.getByRole("status")).toHaveText("Marco is here with you.");

  // The connection turns poor: after about 6 seconds the video is switched off.
  await page.evaluate(() => ((window as unknown as { badLink: boolean }).badLink = true));
  await expect(page.getByRole("status")).toHaveText(
    "Marco is still with you. The picture will be back soon.",
    { timeout: 20_000 },
  );
  await expect(page.getByTestId("companion-picture")).toHaveText("M");
  await expect(
    companion.getByText("Your video is paused to keep your voice clear."),
  ).toBeVisible();
  // The voice still plays: the video element is still running underneath, with sound.
  const video = page.getByLabel("Live video from Marco");
  expect(
    await video.evaluate(
      (v: HTMLVideoElement) =>
        !v.paused && !v.muted && (v.srcObject as MediaStream).getAudioTracks().length === 1,
    ),
  ).toBe(true);
  // No new pictures arrive any more: the companion really stopped sending video.
  const frames = () =>
    video.evaluate((v: HTMLVideoElement) => v.getVideoPlaybackQuality().totalVideoFrames);
  const before = await frames();
  await page.waitForTimeout(2000);
  expect(await frames()).toBe(before);
  await expectAccessibleForRider(page);
  // Staff are told too.
  const staff = await context.newPage();
  await staff.goto(`/staff/${code}`);
  await expect(staff.getByTestId("connection-Rider's screen")).toContainText(
    "Poor connection (video paused, sound only",
  );

  // The connection gets good again: after 10 good seconds, a smaller picture comes back...
  await page.evaluate(() => ((window as unknown as { badLink: boolean }).badLink = false));
  await expect(page.getByRole("status")).toHaveText("Marco is here with you.", {
    timeout: 30_000,
  });
  await expect(
    companion.getByText("Your video is sent in lower quality because the connection is weak."),
  ).toBeVisible();
  // ...and after 10 more good seconds, the full picture.
  await expect(companion.getByText(/Your video is/)).toHaveCount(0, { timeout: 30_000 });
});
