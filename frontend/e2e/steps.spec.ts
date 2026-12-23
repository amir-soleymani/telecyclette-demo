import { expect, test } from "@playwright/test";
import { createRoom, expectAccessible, openSettings } from "./helpers";

// The staff page follows the ride in three steps: Set up, Ride, After.

test("the staff page moves from Set up to Ride to After", async ({ page, request }) => {
  await page.goto(`/staff/${await createRoom(request)}`);
  const current = page.locator('[aria-current="step"]');

  // Set up: the links and the limits, no red flags yet.
  await expect(current).toHaveText(/Set up/);
  await expect(page.getByRole("heading", { name: "Share the links" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Chest pain" })).toHaveCount(0);
  await expectAccessible(page);

  // The pedaling set before the start is kept when the ride starts.
  await page.getByLabel(/Simulated speed/).fill("40");
  await page.getByRole("button", { name: "Start the ride" }).click();
  await expect(current).toHaveText(/Ride/);
  await expect(page.getByRole("button", { name: "Chest pain" })).toBeVisible();
  // The numbers are large; the links and the controls wait in the closed Settings.
  await expect(page.getByText("Simulated speed: 40 rpm")).toBeHidden();
  await expect(page.getByRole("link", { name: /\/rider\// })).toBeHidden();
  await expectAccessible(page);
  await openSettings(page);
  await expect(page.getByText("Simulated speed: 40 rpm")).toBeVisible();
  await expect(page.getByRole("link", { name: /\/rider\// })).toBeVisible();
  await expectAccessible(page);

  // After: how it ended and the way to the report. The pedaling panel has closed.
  await page.getByRole("button", { name: "Finish the ride" }).click();
  await expect(current).toHaveText(/After/);
  await expect(page.getByRole("link", { name: "Open the session report" })).toBeVisible();
  await expect(page.getByText(/Simulated speed/)).toHaveCount(0);
  await expectAccessible(page);

  // A reload opens the same step: it comes from the saved ride.
  await page.reload();
  await expect(current).toHaveText(/After/);
});
