import { expect, test, type Page } from "@playwright/test";
import { createRoom, expectAccessible, expectAccessibleForRider } from "./helpers";

// Starts a call between rider and companion, then starts the ride on the staff page.
async function startRideWithCall(rider: Page, companion: Page, staff: Page, code: string) {
  await rider.goto(`/rider/${code}`);
  await companion.goto(`/companion/${code}`);
  await companion.getByRole("button", { name: "Join the ride" }).click();
  await expect(rider.getByRole("status")).toHaveText("Marco is here with you.");
  await staff.goto(`/staff/${code}`);
  await staff.getByRole("button", { name: "Start the ride" }).click();
  await staff.getByRole("button", { name: "Take the question away" }).click();
}

test("a red flag stops the ride calmly on every screen, and only staff see why", async ({
  page: rider,
  context,
  request,
}) => {
  const code = await createRoom(request);
  const companion = await context.newPage();
  const staff = await context.newPage();
  await startRideWithCall(rider, companion, staff, code);
  await expectAccessible(staff);

  await staff.getByRole("button", { name: "Dizziness" }).click();

  await expect(staff.getByText("The ride has ended. Reason: Dizziness.")).toBeVisible();
  await expect(rider.getByRole("status")).toHaveText("The ride has stopped. A helper is with you.");
  await expect(companion.getByRole("status")).toContainText("stopped the ride early");
  // The medical reason is never shown to the rider or the companion.
  await expect(rider.getByText(/dizz/i)).toHaveCount(0);
  await expect(companion.getByText(/dizz/i)).toHaveCount(0);
  // The call has ended: the rider's video has nothing to show any more.
  await expect
    .poll(() =>
      rider
        .getByLabel("Live video from Marco")
        .evaluate((video: HTMLVideoElement) => video.srcObject),
    )
    .toBeNull();
  await expectAccessibleForRider(rider);

  // The timer has stopped.
  const time = await staff.getByText(/Ride time:/).textContent();
  await staff.waitForTimeout(1500);
  await expect(staff.getByText(/Ride time:/)).toHaveText(time!);

  // A reload still shows the ended ride, without starting the camera again.
  await rider.reload();
  await expect(rider.getByRole("status")).toHaveText("The ride has stopped. A helper is with you.");
});

test("finishing normally asks the rider how they feel, then says well done", async ({
  page: rider,
  context,
  request,
}) => {
  const code = await createRoom(request);
  const companion = await context.newPage();
  const staff = await context.newPage();
  await startRideWithCall(rider, companion, staff, code);

  await staff.getByRole("button", { name: "Finish the ride" }).click();

  await expect(rider.getByRole("heading", { name: "How are you feeling now?" })).toBeVisible();
  await rider.getByRole("button", { name: "Very happy" }).click();
  await expect(rider.getByRole("status")).toHaveText("Thank you.");
  await expect(rider.getByRole("status")).toHaveText("The ride has finished. Well done!");
  await expect(companion.getByRole("status")).toContainText("The ride has finished");
  await expect(staff.getByText("After the ride: Very happy (5 of 5)")).toBeVisible();
  await expect(staff.getByText("Reason: Finished normally.")).toBeVisible();
});
