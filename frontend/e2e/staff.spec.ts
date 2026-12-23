import { expect, test, type Page } from "@playwright/test";
import { createRoom, expectAccessible, expectAccessibleForRider, openSettings } from "./helpers";

// Starts a call between a rider page and a companion page, and waits until the
// rider's video is playing.
async function startCall(rider: Page, companion: Page, code: string) {
  await rider.goto(`/rider/${code}`);
  await companion.goto(`/companion/${code}`);
  await companion.getByRole("button", { name: "Join the ride" }).click();
  await expect(rider.getByRole("status")).toHaveText("Marco is here with you.");
  await expect(companion.getByRole("status")).toHaveText("Riding with Carlo");
}

// Puts a mark on the video's stream object. A restarted call gets a new stream
// object, so if the mark is still there later, the call was never restarted.
function markVideo(page: Page, label: string) {
  return page.getByLabel(label).evaluate((video: HTMLVideoElement) => {
    (video.srcObject as MediaStream & { marked?: boolean }).marked = true;
  });
}

function videoIsStillMarked(page: Page, label: string) {
  return page
    .getByLabel(label)
    .evaluate(
      (video: HTMLVideoElement) =>
        (video.srcObject as (MediaStream & { marked?: boolean }) | null)?.marked === true,
    );
}

// The rider's pedaling speed as the companion sees it, or null if not shown.
async function companionCadence(companion: Page): Promise<number | null> {
  const text = companion.getByText(/Rider’s pedaling/);
  if ((await text.count()) === 0) return null;
  return Number((await text.textContent())!.match(/(\d+) rpm/)![1]);
}

test("the simulator's cadence reaches the companion, and the rider's screen glows", async ({
  page: rider,
  context,
  request,
}) => {
  const code = await createRoom(request);
  const companion = await context.newPage();
  await startCall(rider, companion, code);
  const glow = rider.getByTestId("pedaling-glow");
  await expect(glow).toHaveCSS("opacity", "0");

  const staff = await context.newPage();
  await staff.goto(`/staff/${code}`);
  await expect(staff.getByText("Sending the pedaling speed")).toBeVisible();
  await expectAccessible(staff);

  await staff.getByLabel(/Simulated speed/).fill("60");
  await expect.poll(() => companionCadence(companion)).toBeGreaterThan(40);
  await expect(glow).toHaveCSS("opacity", "1");
  // Gentle feedback only: no numbers for the rider, and nothing announced.
  await expect(rider.getByText(/rpm/)).toHaveCount(0);
  await expect(rider.getByRole("status")).toHaveText("Marco is here with you.");
  await expectAccessibleForRider(rider);

  // When the rider stops, the glow fades away.
  await staff.getByLabel(/Simulated speed/).fill("0");
  await expect.poll(() => companionCadence(companion), { timeout: 20_000 }).toBe(0);
  await expect(glow).toHaveCSS("opacity", "0");

  // When staff leave, the companion no longer sees a cadence.
  await staff.close();
  await expect(companion.getByText(/Rider’s pedaling/)).toHaveCount(0);
});

test("staff joining and leaving doesn't disturb an ongoing call", async ({
  page: rider,
  context,
  request,
}) => {
  const code = await createRoom(request);
  const companion = await context.newPage();
  await startCall(rider, companion, code);
  await markVideo(rider, "Live video from Marco");
  await markVideo(companion, "Live video from the rider");

  const staff = await context.newPage();
  await staff.goto(`/staff/${code}`);
  // The first cadence message has arrived, so staff are surely in the room.
  await expect.poll(() => companionCadence(companion)).toBe(0);
  await staff.close();
  await expect(companion.getByText(/Rider’s pedaling/)).toHaveCount(0);

  await expect(rider.getByRole("status")).toHaveText("Marco is here with you.");
  await expect(companion.getByRole("status")).toHaveText("Riding with Carlo");
  expect(await videoIsStillMarked(rider, "Live video from Marco")).toBe(true);
  expect(await videoIsStillMarked(companion, "Live video from the rider")).toBe(true);
});

test("staff in the room first don't count as the call partner", async ({
  page: rider,
  context,
  request,
}) => {
  const code = await createRoom(request);
  const staff = await context.newPage();
  await staff.goto(`/staff/${code}`);
  await expect(staff.getByText("Sending the pedaling speed")).toBeVisible();

  await rider.goto(`/rider/${code}`);
  await expect(rider.getByRole("status")).toHaveText(
    "Waiting for Marco. You don't need to do anything.",
  );
});

test("the arrow keys change the simulated speed", async ({ page, request }) => {
  await page.goto(`/staff/${await createRoom(request)}`);
  await expect(page.getByText("Sending the pedaling speed")).toBeVisible();

  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("ArrowDown");
  await expect(page.getByLabel(/Simulated speed/)).toHaveValue("10");
  await expect(page.getByText(/Simulated speed/)).toHaveText("Simulated speed: 10 rpm");
});

test("says where Bluetooth sensors work when the browser can't use them", async ({
  page,
  request,
}) => {
  // Pretend this browser has no Web Bluetooth (like Safari or Firefox).
  await page.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, "bluetooth", { get: () => undefined });
  });
  await page.goto(`/staff/${await createRoom(request)}`);

  await page.getByLabel("Bluetooth sensor").check();
  await expect(page.getByText("Bluetooth sensors work in Chrome or Edge")).toBeVisible();
  await expectAccessible(page);
});

async function pretendCadenceSensor(page: Page) {
  // A pretend sensor: one pedal turn per 1024 ticks (one second of sensor time),
  // starting near 65535 so the counters roll over to 0 during the test.
  await page.addInitScript(() => {
    let revolutions = 65533;
    let eventTime = 62000;
    const characteristic = Object.assign(new EventTarget(), {
      value: null as DataView | null,
      async startNotifications() {
        setInterval(() => {
          revolutions = (revolutions + 1) % 65536;
          eventTime = (eventTime + 1024) % 65536;
          const data = new DataView(new ArrayBuffer(5));
          data.setUint8(0, 0b10); // crank data only
          data.setUint16(1, revolutions, true);
          data.setUint16(3, eventTime, true);
          characteristic.value = data;
          characteristic.dispatchEvent(new Event("characteristicvaluechanged"));
        }, 300);
        return characteristic;
      },
    });
    const server = {
      connected: true,
      connect: async () => server,
      disconnect: () => (server.connected = false),
      getPrimaryService: async () => ({ getCharacteristic: async () => characteristic }),
    };
    const device = Object.assign(new EventTarget(), { name: "Pretend sensor", gatt: server });
    Object.defineProperty(Navigator.prototype, "bluetooth", {
      get: () => ({ requestDevice: async () => device }),
    });
  });
}

test("shows the cadence from a Bluetooth sensor", async ({ page, request }) => {
  await pretendCadenceSensor(page);
  await page.goto(`/staff/${await createRoom(request)}`);

  await page.getByLabel("Bluetooth sensor").check();
  await page.getByRole("button", { name: "Connect cadence sensor" }).click();

  await expect(page.getByText("Connected to Pretend sensor.")).toBeVisible();
  await expect(page.getByText(/^Now:/)).toHaveText("Now: 60 rpm");
  await expectAccessible(page);
});

test("a sensor connected while setting up keeps working when the ride starts", async ({
  page,
  request,
}) => {
  await pretendCadenceSensor(page);
  await page.goto(`/staff/${await createRoom(request)}`);
  await page.getByLabel("Bluetooth sensor").check();
  await page.getByRole("button", { name: "Connect cadence sensor" }).click();
  await expect(page.getByText(/^Now:/)).toHaveText("Now: 60 rpm");

  await page.getByRole("button", { name: "Start the ride" }).click();
  await expect(page.getByText("of 20 minutes")).toBeVisible();
  await expect(page.getByText(/^Now:/)).toHaveText("Now: 60 rpm");

  // Its controls are now in Settings. If the sensor goes, staff are told on the
  // main page, even with Settings closed.
  await expect(page.getByText("Connected to Pretend sensor.")).toBeHidden();
  await openSettings(page);
  await page.getByRole("button", { name: "Disconnect sensor" }).click();
  await openSettings(page); // a second click closes it
  await expect(page.getByText("No sensor connected. Open Settings below")).toBeVisible();
  await expectAccessible(page);
});

test("saves the cadence every 10 seconds during the ride", async ({ page, request }) => {
  await page.goto(`/staff/${await createRoom(request)}`);
  await page.getByRole("button", { name: "Start the ride" }).click();
  await openSettings(page);
  await page.getByLabel(/Simulated speed/).fill("60");

  // Wait for the next sample the page sends, and check the backend saved it (201 "Created").
  const response = await page.waitForResponse(
    (answer) => answer.url().endsWith("/cadence") && answer.request().method() === "POST",
    { timeout: 15_000 },
  );
  expect(response.status()).toBe(201);
  const sample = response.request().postDataJSON();
  expect(sample.rpm).toBeGreaterThan(0);
  expect(sample.simulated).toBe(true); // it came from the slider, and says so
});
