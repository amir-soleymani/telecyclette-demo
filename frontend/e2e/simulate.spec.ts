import { expect, test } from "@playwright/test";
import { createRoom, expectAccessible } from "./helpers";

// The staff test tools, used the way staff would use them in a demo.
test("staff can pretend the connection is poor, then drop it, then go back", async ({
  page: staff,
  context,
  request,
}) => {
  test.setTimeout(90_000);
  const code = await createRoom(request);
  await staff.goto(`/staff/${code}`);
  const rider = await context.newPage();
  await rider.goto(`/rider/${code}`);
  const companion = await context.newPage();
  await companion.goto(`/companion/${code}`);
  await companion.getByRole("button", { name: "Join the ride" }).click();
  await expect(rider.getByRole("status")).toHaveText("Marco is here with you.");

  await staff.getByText("Test tools: simulate a bad connection").click();
  await expectAccessible(staff);

  // Poor: the voice stays, the picture goes, and everyone sees it is pretend.
  await staff.getByRole("button", { name: "Pretend poor" }).click();
  await expect(staff.getByText("Simulation: pretending the connection is poor")).toBeVisible();
  await expect(rider.getByRole("status")).toHaveText(
    "Marco is still with you. The picture will be back soon.",
    { timeout: 20_000 },
  );
  await expect(companion.getByTestId("connection-quality")).toHaveText(
    "Poor connection (simulated by staff)",
  );
  await expect(staff.getByTestId("connection-Rider's screen")).toContainText("simulated");
  // The rider is never told it's a test (no technical words on their screen).
  await expect(rider.getByText(/simulat/i)).toHaveCount(0);

  // Back to the real connection: the picture comes back by itself.
  await staff.getByRole("button", { name: "Real connection" }).click();
  await expect(rider.getByRole("status")).toHaveText("Marco is here with you.", {
    timeout: 30_000,
  });

  // Drop: both phones lose their link once and come back by themselves.
  await staff.getByRole("button", { name: "Drop the link once" }).click();
  await expect(staff.getByTestId("connection-Rider's screen")).toContainText(
    "reconnected 1 time",
    { timeout: 20_000 },
  );
  await expect(rider.getByRole("status")).toHaveText("Marco is here with you.");
  await expect(companion.getByRole("status")).toHaveText(`Session ${code}: Connected`);
});
