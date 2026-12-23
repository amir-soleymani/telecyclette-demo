import { expect, test } from "@playwright/test";
import { useRealCameras } from "../demo/realCameras";
import { createRoom } from "../e2e/helpers";

// Not a test: a script that walks through a ride and saves a picture of each
// screen for the README (docs/screenshots). Run it with: npm run screenshots
const OUT = "../docs/screenshots";
const BACKEND = "http://localhost:8100";

test("take the README screenshots", async ({ page: home, context, request }) => {
  test.setTimeout(180_000);

  await home.setViewportSize({ width: 1280, height: 800 });
  await home.goto("/");
  await expect(home.getByText("Backend and database are running.")).toBeVisible();
  await home.screenshot({ path: `${OUT}/home.png`, fullPage: true });

  await useRealCameras(context); // real footage instead of the drawing, if downloaded
  const code = await createRoom(request);
  const staff = await context.newPage();
  const rider = await context.newPage();
  const companion = await context.newPage();
  await staff.setViewportSize({ width: 1280, height: 900 });
  await rider.setViewportSize({ width: 1024, height: 768 }); // a tablet by the bike
  await companion.setViewportSize({ width: 390, height: 844 }); // a phone on the bike

  await staff.goto(`/staff/${code}`);
  await rider.goto(`/rider/${code}`);
  await companion.goto(`/companion/${code}`);
  await companion.getByRole("button", { name: "Join the ride" }).click();
  await expect(rider.getByRole("status")).toHaveText("Marco is here with you.");
  // A call starts at low quality and sharpens as it measures the network:
  // give it a few seconds, so the videos look as they do in a real ride.
  await rider.waitForTimeout(12_000);

  // Step 1 on the staff page: share the links, check the call, choose the limits.
  await expect(staff.getByText("Good connection").first()).toBeVisible();
  await staff.screenshot({ path: `${OUT}/staff-setup.png`, fullPage: true });

  // Start the ride; the rider says how they feel before it.
  await staff.getByRole("button", { name: "Start the ride" }).click();
  await expect(rider.getByRole("heading", { name: /How are you feeling/ })).toBeVisible();
  await rider.screenshot({ path: `${OUT}/rider-mood.png` });
  await rider.getByRole("button", { name: "Happy", exact: true }).click();

  // The simulated pedaling: the soft glow comes on around the video.
  // (The arrow keys change it by 5, so the settings can stay closed.)
  for (let rpm = 0; rpm < 45; rpm += 5) await staff.keyboard.press("ArrowUp");
  await expect(rider.getByTestId("pedaling-glow")).toHaveClass(/opacity-100/);
  await expect(rider.getByRole("status")).toHaveText("Marco is here with you.");
  await rider.waitForTimeout(2500); // let the glow finish fading in
  await rider.screenshot({ path: `${OUT}/rider-riding.png` });
  await expect(companion.getByText(/Rider.s pedaling/)).toBeVisible();
  await companion.screenshot({ path: `${OUT}/companion.png` });

  // The exertion check-in.
  await staff.getByRole("button", { name: "Ask how hard it feels now" }).click();
  await expect(rider.getByRole("heading", { name: "How hard does this feel?" })).toBeVisible();
  await rider.screenshot({ path: `${OUT}/rider-exertion.png` });
  await rider.getByRole("button", { name: "Moderate", exact: true }).click();
  await expect(staff.getByText(/^Latest: Moderate/)).toBeVisible();
  await staff.waitForTimeout(3000); // a few cadence readings and connection reports
  await staff.evaluate(() => window.scrollTo(0, 0)); // the right column sticks to the top
  await staff.screenshot({ path: `${OUT}/staff.png`, fullPage: true });

  // A poor connection: the picture goes, the voice stays, and the rider sees who is with them.
  await request.post(`${BACKEND}/rooms/${code}/simulate`, { data: { condition: "poor" } });
  await expect(rider.getByTestId("companion-picture")).toBeVisible({ timeout: 30_000 });
  await rider.screenshot({ path: `${OUT}/rider-picture-off.png` });
  await request.post(`${BACKEND}/rooms/${code}/simulate`, { data: { condition: "off" } });

  // Step 3: finish, the rider says how they feel now, and staff see the way to the report.
  await staff.getByRole("button", { name: "Finish the ride" }).click();
  await rider.getByRole("button", { name: "Very happy", exact: true }).click();
  await expect(staff.getByText("After the ride: Very happy (5 of 5)")).toBeVisible();
  await staff.screenshot({ path: `${OUT}/staff-after.png`, fullPage: true });

  // The report of the demo ride (backend/app/seed.py).
  const report = await context.newPage();
  await report.setViewportSize({ width: 1280, height: 900 });
  await report.goto("/reports/1");
  await expect(report.getByRole("heading", { name: "Ride report" })).toBeVisible();
  await report.screenshot({ path: `${OUT}/report.png`, fullPage: true });
});
