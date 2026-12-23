import { expect, test } from "@playwright/test";
import { createRoom, expectAccessible } from "./helpers";

test("home page is accessible", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("RideAlong");
  await expectAccessible(page);
});

test("staff create a session, and both sides see what they filled in", async ({ page }) => {
  await page.goto("/staff");
  await expectAccessible(page);

  await page.getByLabel("Rider's first name").fill("Carlo");
  await page.getByLabel("Companion's first name").fill("Anna");
  await page.getByLabel(/Where they ride/).fill("by the sea");
  await page.getByRole("button", { name: "Create session" }).click();
  const riderLink = page.getByRole("link", { name: /\/rider\// });
  await expect(riderLink).toBeVisible();
  await expectAccessible(page);

  await page.goto((await riderLink.getAttribute("href"))!);
  await expect(page.getByRole("heading")).toHaveText("Riding with Anna by the sea");
});

test("companion page is accessible before and after joining", async ({ page, request }) => {
  await page.goto(`/companion/${await createRoom(request)}`);
  await expectAccessible(page);

  await page.getByRole("button", { name: "Join the ride" }).click();
  await expect(page.getByRole("status")).toContainText("Waiting for the rider");
  await expectAccessible(page);
});
