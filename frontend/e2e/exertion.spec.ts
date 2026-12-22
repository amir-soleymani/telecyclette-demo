import { expect, test, type Page } from "@playwright/test";
import { createRoom, expectAccessible, expectAccessibleForRider } from "./helpers";

// Opens the rider's screen and the staff page, starts the ride, and skips the
// mood question, so the exertion question can be asked.
async function startRide(rider: Page, staff: Page, code: string) {
  await rider.goto(`/rider/${code}`);
  await staff.goto(`/staff/${code}`);
  await staff.getByRole("button", { name: "Start the ride" }).click();
  await staff.getByRole("button", { name: "Take the question away" }).click();
}

test("the rider answers how hard it feels, and staff see it with the time", async ({
  page: rider,
  context,
  request,
}) => {
  await rider.setViewportSize({ width: 768, height: 600 }); // a small tablet
  const code = await createRoom(request);
  const staff = await context.newPage();
  await startRide(rider, staff, code);

  await staff.getByRole("button", { name: "Ask how hard it feels now" }).click();

  await expect(rider.getByRole("heading", { name: "How hard does this feel?" })).toBeVisible();
  await expect(rider.getByRole("button")).toHaveCount(6); // five pictures + "Read aloud"
  await expectAccessibleForRider(rider);

  await rider.getByRole("button", { name: "Hard", exact: true }).click();

  await expect(rider.getByRole("status")).toHaveText("Thank you.");
  await expect(staff.getByText(/^Latest: Hard at 00:0\d$/)).toBeVisible();
  await expect(staff.getByRole("list", { name: "All check-ins" })).toContainText("Hard");
  await expectAccessible(staff);
});

test("an unanswered question goes away by itself and counts as 'no answer'", async ({
  page: rider,
  context,
  request,
}) => {
  const code = await createRoom(request);
  const staff = await context.newPage();
  await startRide(rider, staff, code);

  await staff.getByRole("button", { name: "Ask how hard it feels now" }).click();
  await expect(rider.getByRole("heading", { name: "How hard does this feel?" })).toBeVisible();

  // In the tests it goes away after 3 seconds (30 in real use).
  await expect(rider.getByRole("heading", { name: "How hard does this feel?" })).toHaveCount(0, {
    timeout: 8_000,
  });
  await expect(staff.getByRole("list", { name: "All check-ins" })).toContainText("no answer");
  await expect(staff.getByText("Latest: no answer yet")).toBeVisible();

  // Silence may mean something is wrong, so staff are asked to look. The rider sees nothing.
  const alert = staff.getByRole("alert", { name: "Suggestions for staff" });
  await expect(alert).toContainText("Please check on the rider.");
  await expectAccessible(staff);
  await staff.getByRole("button", { name: "Noted" }).click();
  await expect(alert).toBeEmpty();
});

test("an answer above the limit suggests a rest to staff, until they press 'Noted'", async ({
  page: rider,
  context,
  request,
}) => {
  const code = await createRoom(request);
  const staff = await context.newPage();
  await rider.goto(`/rider/${code}`);
  await staff.goto(`/staff/${code}`);
  await staff.getByLabel("Suggest a rest if the rider answers above").selectOption("3");
  await staff.getByRole("button", { name: "Start the ride" }).click();
  await staff.getByRole("button", { name: "Take the question away" }).click();

  await staff.getByRole("button", { name: "Ask how hard it feels now" }).click();
  await rider.getByRole("button", { name: "Hard", exact: true }).click();

  const alert = staff.getByRole("alert", { name: "Suggestions for staff" });
  await expect(alert).toContainText("Suggestion: rest.");
  await expect(alert).toContainText("above the limit you set (“Moderate”)");
  await expectAccessible(staff);
  // Only a suggestion: the rider's screen doesn't change.
  await expect(rider.getByText(/rest/i)).toHaveCount(0);

  await staff.getByRole("button", { name: "Noted" }).click();
  await expect(alert).toBeEmpty();
});
