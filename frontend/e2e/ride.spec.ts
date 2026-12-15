import { expect, test } from "@playwright/test";
import { createRoom, expectAccessible } from "./helpers";

test("staff choose the limits, start the ride, and the timer keeps going after a reload", async ({
  page: staff,
  request,
}) => {
  const code = await createRoom(request);
  await staff.goto(`/staff/${code}`);

  await staff.getByLabel("Longest ride time").selectOption("30");
  await staff.getByLabel("Suggest a rest if the rider answers above").selectOption("3");
  await staff.getByLabel(/Rider’s age/).fill("82");
  await expectAccessible(staff);
  await staff.getByRole("button", { name: "Start the ride" }).click();

  await expect(staff.getByText("of 30 minutes")).toBeVisible();
  await expect(staff.getByText("Suggest a rest above: Moderate")).toBeVisible();
  await expect(staff.getByText("Rider’s age: 82")).toBeVisible();
  await expect(staff.getByText("00:02")).toBeVisible({ timeout: 5_000 });
  await expectAccessible(staff);

  // After a reload the ride is still running: the start time comes from the database.
  await staff.reload();
  await expect(staff.getByText("of 30 minutes")).toBeVisible();
  await expect(staff.getByRole("button", { name: "Start the ride" })).toHaveCount(0);
  await expect(staff.getByText("Rider’s age: 82")).toBeVisible();
});
