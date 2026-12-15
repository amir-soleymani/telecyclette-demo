import { expect, test } from "@playwright/test";
import { createRoom, expectAccessible, expectAccessibleForRider } from "./helpers";

test("the rider is asked how they feel before and after, and staff see the answers", async ({
  page: rider,
  context,
  request,
}) => {
  // A small tablet: the five faces must still fit without scrolling.
  await rider.setViewportSize({ width: 768, height: 600 });
  const code = await createRoom(request);
  await rider.goto(`/rider/${code}`);
  const staff = await context.newPage();
  await staff.goto(`/staff/${code}`);
  await staff.getByRole("button", { name: "Start the ride" }).click();

  // Starting the ride asks the first question.
  await expect(rider.getByRole("heading", { name: "How are you feeling today?" })).toBeVisible();
  await expect(rider.getByRole("button")).toHaveCount(6); // five faces + "Read aloud"
  await expectAccessibleForRider(rider);
  await expect(staff.getByRole("status").filter({ hasText: "being asked" })).toBeVisible();

  await rider.getByRole("button", { name: "Happy", exact: true }).click();
  await expect(rider.getByRole("status")).toHaveText("Thank you.");
  await expect(staff.getByText("Before the ride: Happy (4 of 5)")).toBeVisible();
  await expectAccessible(staff);

  // Staff ask again at the end of the ride.
  await staff.getByRole("button", { name: "Ask how they feel now (after)" }).click();
  await expect(rider.getByRole("heading", { name: "How are you feeling now?" })).toBeVisible();

  // After a reload, the rider still sees the open question.
  await rider.reload();
  await expect(rider.getByRole("heading", { name: "How are you feeling now?" })).toBeVisible();

  await rider.getByRole("button", { name: "Very happy" }).click();
  await expect(staff.getByText("After the ride: Very happy (5 of 5)")).toBeVisible();
});

test("staff can take the question away if the rider doesn't want to answer", async ({
  page: rider,
  context,
  request,
}) => {
  const code = await createRoom(request);
  await rider.goto(`/rider/${code}`);
  const staff = await context.newPage();
  await staff.goto(`/staff/${code}`);
  await staff.getByRole("button", { name: "Start the ride" }).click();
  await expect(rider.getByRole("heading", { name: "How are you feeling today?" })).toBeVisible();

  await staff.getByRole("button", { name: "Take the question away" }).click();

  await expect(rider.getByRole("heading", { name: /How are you feeling/ })).toHaveCount(0);
  await expect(rider.getByRole("status")).toHaveText(
    "Waiting for Marco. You don't need to do anything.",
  );
  await expect(staff.getByText("Before the ride: no answer yet")).toBeVisible();
});
