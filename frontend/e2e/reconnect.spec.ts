import { expect, test, type WebSocketRoute } from "@playwright/test";
import { createRoom } from "./helpers";

// The rider never has to press anything to get back into the ride.
test("the call comes back by itself when the link to the backend drops", async ({
  page,
  context,
  request,
}) => {
  // Playwright stands in the middle of the rider's WebSocket, passing messages
  // both ways, so the test can cut the link whenever it wants.
  const links: { page: WebSocketRoute; server: WebSocketRoute }[] = [];
  await page.routeWebSocket(/\/ws\?role=rider/, (ws) => {
    links.push({ page: ws, server: ws.connectToServer() });
  });

  const code = await createRoom(request);
  await page.goto(`/rider/${code}`);
  const companion = await context.newPage();
  await companion.goto(`/companion/${code}`);
  await companion.getByRole("button", { name: "Join the ride" }).click();
  await expect(page.getByRole("status")).toHaveText("Marco is here with you.");

  // Cut the link, as if the Wi-Fi dropped for a moment.
  await links[0].page.close();
  await links[0].server.close();
  await expect(page.getByRole("status")).toHaveText(
    "The picture has paused. Please wait a moment.",
  );

  // No button to press: the page joins again and the call starts over.
  await expect(page.getByRole("button", { name: "Try again" })).toHaveCount(0);
  await expect(page.getByRole("status")).toHaveText("Marco is here with you.", {
    timeout: 20_000,
  });
  expect(links.length).toBe(2); // it really opened a second connection
  await expect(companion.getByRole("status")).toHaveText(`Session ${code}: Connected`);
});

test("says the session is not open when it disappeared during a lost link", async ({
  page,
}) => {
  // A room code that never existed stands in for a room lost in a backend restart:
  // the page's first check passes (we fake it), the reconnect check doesn't.
  let checks = 0;
  await page.route(/\/rooms\/GONE22$/, (route) => {
    checks += 1;
    return checks === 1
      ? route.fulfill({ json: { code: "GONE22", companion_name: "Marco", place: "", ride: null } })
      : route.continue();
  });
  await page.goto("/rider/GONE22");
  // The backend refuses to join an unknown room, which looks like a lost link.
  await expect(page.getByRole("status")).toHaveText(
    "This ride is not open. Please ask a helper.",
    { timeout: 20_000 },
  );
});

test("the companion repairs a broken call: new route first, then a fresh call", async ({
  page,
  context,
  request,
}) => {
  const companion = await context.newPage();
  // Keep a list of the companion's calls, and note every "new route" (ICE restart) offer.
  await companion.addInitScript(() => {
    const record = window as unknown as { peers: RTCPeerConnection[]; routeRestarts: number };
    record.peers = [];
    record.routeRestarts = 0;
    // The companion makes an offer for every call, so we watch createOffer.
    // ("as" tells TypeScript to treat it as a plain function; the real one has
    // an old second form we don't use.)
    const prototype = RTCPeerConnection.prototype as unknown as {
      createOffer: (this: RTCPeerConnection, options?: RTCOfferOptions) => Promise<unknown>;
    };
    const realCreateOffer = prototype.createOffer;
    prototype.createOffer = function (options) {
      if (!record.peers.includes(this)) record.peers.push(this);
      if (options?.iceRestart) record.routeRestarts += 1;
      return realCreateOffer.call(this, options);
    };
  });

  const code = await createRoom(request);
  await page.goto(`/rider/${code}`);
  await companion.goto(`/companion/${code}`);
  await companion.getByRole("button", { name: "Join the ride" }).click();
  await expect(companion.getByRole("status")).toHaveText(`Session ${code}: Connected`);

  // Pretend the browser gave up on the call ("failed"). We can't break a real
  // network inside a test, so we change what the call reports about itself.
  await companion.evaluate(() => {
    const { peers } = window as unknown as { peers: RTCPeerConnection[] };
    const call = peers.at(-1)!;
    Object.defineProperty(call, "connectionState", { get: () => "failed" });
    call.dispatchEvent(new Event("connectionstatechange"));
  });
  await expect(companion.getByRole("status")).toHaveText(
    `Session ${code}: The connection dropped. Reconnecting by itself…`,
  );

  // 1. It tries a new route at once.
  await expect
    .poll(() => companion.evaluate(() => (window as unknown as { routeRestarts: number }).routeRestarts))
    .toBe(1);
  // 2. Our pretend call still says "failed", so 10 seconds later it calls again from the start.
  await expect(companion.getByRole("status")).toHaveText(`Session ${code}: Connected`, {
    timeout: 20_000,
  });
  const calls = await companion.evaluate(() => (window as unknown as { peers: unknown[] }).peers.length);
  expect(calls).toBe(2);
  await expect(page.getByRole("status")).toHaveText("Marco is here with you.");
});
