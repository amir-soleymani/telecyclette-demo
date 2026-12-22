import { expect, test } from "@playwright/test";
import { expectAccessible } from "./helpers";

// The test backend starts with the demo ride from backend/app/seed.py.

test("the list of reports shows the demo ride and is accessible", async ({ page }) => {
  await page.goto("/reports");
  await expect(page.getByRole("link", { name: /R-0042/ })).toBeVisible();
  await expectAccessible(page);
});

test("the report of the demo ride shows the key facts and is accessible", async ({ page }) => {
  await page.goto("/reports");
  await page
    .getByRole("link", { name: /R-0042/ })
    .first()
    .click();

  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Ride report");
  await expect(page.getByText("Rose (R-0042)", { exact: false })).toBeVisible();
  await expect(page.getByRole("definition").filter({ hasText: /^20 min$/ })).toBeVisible();
  await expect(page.getByText("Felt better after the ride (+1).")).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: "No answer" })).toBeVisible();
  // The demo ride is invented, and the report says so.
  await expect(page.getByText(/pedaling and heart rate on this page are simulated/)).toBeVisible();
  await expectAccessible(page);

  // The CSV link downloads the research export.
  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: "Download CSV" }).click();
  expect((await download).suggestedFilename()).toMatch(/^ride-\d+-events\.csv$/);
});

test("a report that doesn't exist says so calmly", async ({ page }) => {
  await page.goto("/reports/99999");
  await expect(page.getByText(/No finished ride/)).toContainText(
    "No finished ride with this number",
  );
});
