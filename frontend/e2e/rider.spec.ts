import { expect, test } from "@playwright/test";
import { createRoom, expectAccessibleForRider } from "./helpers";

// role="status" is the text that screen readers announce.

test("joins by itself and says who the ride is with", async ({ page, request }) => {
  await page.goto(`/rider/${await createRoom(request)}`);

  await expect(page.getByRole("heading")).toHaveText("Riding with Marco along the river");
  await expect(page.getByRole("status")).toHaveText(
    "Waiting for Marco. You don't need to do anything.",
  );
  await expectAccessibleForRider(page);
});

test("shows the video during the call, and a calm message after it", async ({
  page,
  context,
  request,
}) => {
  const code = await createRoom(request);
  await page.goto(`/rider/${code}`);
  const companion = await context.newPage();
  await companion.goto(`/companion/${code}`);
  await companion.getByRole("button", { name: "Join the ride" }).click();

  await expect(page.getByRole("status")).toHaveText("Marco is here with you.");
  // The video is really playing: its time moves forward and it has a size.
  const video = page.getByLabel("Live video from Marco");
  await expect
    .poll(() => video.evaluate((v: HTMLVideoElement) => v.currentTime > 0 && v.videoWidth > 0))
    .toBe(true);
  // No technical details for the rider.
  await expect(page.getByText(/kbps|fps/)).toHaveCount(0);
  await expectAccessibleForRider(page);

  await companion.close();
  await expect(page.getByRole("status")).toHaveText(
    "Waiting for Marco. You don't need to do anything.",
  );
});

test("offers one button when the browser blocks the sound", async ({ page, context, request }) => {
  // Pretend the browser refuses to play until the person presses something.
  await page.addInitScript(() => {
    let pressed = false;
    addEventListener("click", () => (pressed = true), { capture: true });
    const realPlay = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      return pressed
        ? realPlay.call(this)
        : Promise.reject(new DOMException("blocked", "NotAllowedError"));
    };
  });
  const code = await createRoom(request);
  await page.goto(`/rider/${code}`);
  const companion = await context.newPage();
  await companion.goto(`/companion/${code}`);
  await companion.getByRole("button", { name: "Join the ride" }).click();

  await expect(page.getByRole("status")).toHaveText("Marco is here. Press the button to begin.");
  await expectAccessibleForRider(page);
  await page.getByRole("button", { name: "Begin" }).click();
  await expect(page.getByRole("status")).toHaveText("Marco is here with you.");
});

test("stays calm when the session doesn't exist", async ({ page }) => {
  await page.goto("/rider/NOPE22");

  await expect(page.getByRole("status")).toHaveText("This ride is not open. Please ask a helper.");
  await expectAccessibleForRider(page);
});

test("stays calm when the camera can't start", async ({ page, request }) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () => Promise.reject(new Error("no camera"));
  });
  await page.goto(`/rider/${await createRoom(request)}`);

  await expect(page.getByRole("status")).toHaveText(
    "The camera is not on yet. Please ask a helper.",
  );
  await expectAccessibleForRider(page);
});

test("can go back to the ride with the keyboard after a lost connection", async ({
  page,
  context,
  request,
}) => {
  const code = await createRoom(request);
  await page.goto(`/rider/${code}`);
  await expect(page.getByRole("status")).toContainText("Waiting for Marco");

  // A second rider page takes the place of the first, which loses its connection.
  const other = await context.newPage();
  await other.goto(`/rider/${code}`);
  await expect(page.getByRole("status")).toHaveText(
    "The ride has paused. Press the button to go back to it.",
  );
  await expectAccessibleForRider(page);

  await other.close();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Try again" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("status")).toContainText("Waiting for Marco");
});

test("reads the message aloud", async ({ page, request }) => {
  // Replace the browser's voice with one that only remembers what it was asked.
  await page.addInitScript(() => {
    window.speechSynthesis.speak = (speech) => {
      document.documentElement.dataset.spoken = speech.text;
    };
  });
  await page.goto(`/rider/${await createRoom(request)}`);
  await expect(page.getByRole("status")).toContainText("Waiting for Marco");

  await page.getByRole("button", { name: "Read aloud" }).click();

  await expect(page.locator("html")).toHaveAttribute(
    "data-spoken",
    "Riding with Marco along the river. Waiting for Marco. You don't need to do anything.",
  );
});

test("fits on a small tablet without scrolling", async ({ page, request }) => {
  await page.setViewportSize({ width: 768, height: 600 });
  await page.goto(`/rider/${await createRoom(request)}`);

  await expect(page.getByRole("status")).toContainText("Waiting for Marco");
  await expectAccessibleForRider(page);
});
