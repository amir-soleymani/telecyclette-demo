import { mkdirSync, writeFileSync } from "node:fs";
import { expect, test, type FrameLocator, type Locator, type Page } from "@playwright/test";
import { SCENES, type SceneName } from "./script";
import { useRealCameras } from "./realCameras";
import { narrate } from "./voice";

// Not a test: plays the demo script (script.ts) in the real app, from the home
// page to the report, and records the screen. The part being explained is lit
// up and the rest is greyed out. mux.mjs then adds the narration.
// Run both with: npm run demo-video
const OUT = "test-results/demo";
const FRONTEND = "http://localhost:3100";
const BACKEND = "http://localhost:8100";

type Screen = "staff" | "rider" | "companion";

test("record the demo video", async ({ browser, request }) => {
  test.setTimeout(900_000);

  // 1. The narration of every scene, made before recording so we know how long each one is.
  mkdirSync(OUT, { recursive: true });
  const voice = Object.fromEntries(
    (Object.keys(SCENES) as SceneName[]).map((name) => [
      name,
      narrate(SCENES[name], `${OUT}/${name}`),
    ]),
  ) as Record<SceneName, { file: string; seconds: number }>;

  // 2. The stage: one browser page with the three screens in it (demo/stage.html).
  const context = await browser.newContext({
    viewport: { width: 1920, height: 1080 },
    recordVideo: { dir: OUT, size: { width: 1920, height: 1080 } },
    permissions: ["camera", "microphone"],
  });
  // The riverside clip and the rider clip: the cameras, and the first seconds of the video.
  if (!(await useRealCameras(context))) throw new Error("Run `npm run demo-footage` first.");
  const startedAt = Date.now();
  const stage = await context.newPage();
  // Served from the app's own address, so the screens in it count as the same
  // site: the camera and the microphone are allowed, and the script can reach inside.
  await stage.route(`${FRONTEND}/demo-stage`, (route) =>
    route.fulfill({ path: "demo/stage.html", contentType: "text/html" }),
  );
  await stage.goto(`${FRONTEND}/demo-stage`);
  const staff = stage.frameLocator("#staff");
  const rider = stage.frameLocator("#rider");
  const companion = stage.frameLocator("#companion");
  const frames: Record<Screen, FrameLocator> = { staff, rider, companion };

  const open = (id: Screen | "report", path: string) =>
    stage.evaluate(
      ([frameId, src]) => {
        (document.getElementById(frameId) as HTMLIFrameElement).src = src;
      },
      [id, `${FRONTEND}${path}`],
    );
  const pause = (ms: number) => stage.waitForTimeout(ms);

  // Lights up these screens and greys out the others.
  async function focus(...screens: Screen[]) {
    await stage.evaluate((lit) => {
      for (const id of ["staff", "rider", "companion"]) {
        const dim = !(lit as string[]).includes(id);
        document.getElementById(id)!.classList.toggle("dim", dim);
        document.getElementById(`${id}-label`)!.classList.toggle("dim", dim);
      }
    }, screens);
  }

  // Inside one screen: a peach frame around one part, the rest of that screen darker.
  async function spot(target: Locator) {
    await target.scrollIntoViewIfNeeded();
    await target.evaluate((element) => {
      const page = window as unknown as { spotted?: Element | null };
      let ring = document.getElementById("demo-spot");
      if (!ring) {
        ring = document.createElement("div");
        ring.id = "demo-spot";
        Object.assign(ring.style, {
          position: "fixed",
          pointerEvents: "none", // clicks go through to the page
          zIndex: "99999",
          borderRadius: "24px",
          boxShadow: "0 0 0 6px #f3c9a6, 0 0 0 9999px rgba(29, 36, 34, 0.5)",
          transition: "all 0.5s ease",
          opacity: "0",
        });
        document.body.appendChild(ring);
        // Follow the part as the page changes or scrolls.
        const follow = () => {
          const spotted = page.spotted;
          if (spotted && spotted.isConnected) {
            const box = spotted.getBoundingClientRect();
            Object.assign(ring!.style, {
              left: `${box.left - 10}px`,
              top: `${box.top - 10}px`,
              width: `${box.width + 20}px`,
              height: `${box.height + 20}px`,
              opacity: "1",
            });
          } else ring!.style.opacity = "0";
          requestAnimationFrame(follow);
        };
        follow();
      }
      page.spotted = element;
    });
  }

  async function unspot(...screens: Screen[]) {
    for (const screen of screens) {
      await frames[screen]
        .locator("body")
        .evaluate(() => {
          (window as unknown as { spotted?: Element | null }).spotted = null;
        })
        .catch(() => {}); // the screen may not be open yet
    }
  }

  // When each scene starts (seconds into the video), for mux.mjs.
  const timeline: { scene: SceneName; at: number; file: string }[] = [];

  // Shows the caption, runs the scene's steps, then waits until the narration
  // is over (plus a short breath), whichever takes longer.
  async function scene(name: SceneName, chapter: string, steps: () => Promise<void>) {
    timeline.push({ scene: name, at: (Date.now() - startedAt) / 1000, file: voice[name].file });
    await stage.evaluate(
      ([text, label]) => {
        document.getElementById("caption")!.textContent = text;
        document.getElementById("chapter")!.innerHTML = label;
      },
      [SCENES[name], chapter],
    );
    const sceneStart = Date.now();
    await steps();
    const left = voice[name].seconds * 1000 + 600 - (Date.now() - sceneStart);
    if (left > 0) await pause(left);
    const took = (Date.now() - sceneStart) / 1000;
    console.log(`${name}: ${took.toFixed(1)}s (voice ${voice[name].seconds.toFixed(1)}s)`);
  }

  // ---- The ride, scene by scene ----

  // The clips must be ready before the first scene, or the video opens on an empty page.
  await stage.waitForFunction(() =>
    [...document.querySelectorAll("video")].every((video) => video.readyState >= 3),
  );
  await scene("opening", "", async () => {
    await stage.evaluate(() => {
      for (const video of document.querySelectorAll("video")) video.play();
    });
    await open("staff", "/"); // loads behind the opening
  });

  await scene("title", "", async () => {
    await stage.evaluate(() => {
      const opening = document.getElementById("opening")!;
      opening.style.opacity = "0";
      setTimeout(() => opening.remove(), 1000);
    });
  });

  await scene("home", "", async () => {
    await hide(stage, "title");
    const cards = staff.locator("section[aria-labelledby='staff-heading']").locator("..");
    await pause(800);
    await spot(cards);
  });

  let code = "";
  await scene("create", "", async () => {
    const startLink = staff.getByRole("link", { name: "Start a ride session" });
    await spot(startLink);
    await pause(1800);
    await startLink.click();
    await expect(
      staff.getByRole("heading", { level: 1, name: "Start a ride session" }),
    ).toBeVisible();
    const form = staff
      .locator("form")
      .filter({ has: staff.getByRole("button", { name: "Create session" }) });
    await spot(form);
    await staff.getByLabel("Rider's first name").pressSequentially("Carlo", { delay: 120 });
    await staff.getByLabel("Companion's first name").pressSequentially("Marco", { delay: 120 });
    await staff.getByLabel(/Where they ride/).pressSequentially("along the river", { delay: 70 });
    await pause(500);
    await staff.getByRole("button", { name: "Create session" }).click();
    await expect(staff.getByRole("heading", { name: "Share the links" })).toBeVisible();
    code = await stage.evaluate(
      () =>
        (document.getElementById("staff") as HTMLIFrameElement).contentWindow!.location.pathname,
    );
    code = code.split("/").pop()!;
  });

  await scene("links", "1 · Set up", async () => {
    await spot(staff.getByRole("heading", { name: "Share the links" }).locator(".."));
  });

  await scene("rider", "1 · Set up<small>The rider’s tablet joins by itself</small>", async () => {
    await unspot("staff");
    await stage.evaluate(() => document.body.classList.replace("solo", "trio"));
    await focus("rider");
    await open("rider", `/rider/${code}`);
  });

  await scene(
    "companion",
    "1 · Set up<small>The companion joins from a phone</small>",
    async () => {
      await focus("companion");
      await open("companion", `/companion/${code}`);
      const join = companion.getByRole("button", { name: "Join the ride" });
      await spot(join);
      await pause(2500);
      await join.click();
      await unspot("companion");
      await expect(rider.getByRole("status")).toHaveText("Marco is here with you.");
    },
  );

  await scene("call", "1 · Set up<small>Check the call</small>", async () => {
    await focus("staff");
    await spot(staff.getByRole("heading", { name: "Call connection" }).locator(".."));
    await expect(staff.getByText("Good connection")).toHaveCount(2);
  });

  await scene("limits", "1 · Set up<small>Safety limits, then start</small>", async () => {
    await spot(staff.locator("form").filter({ hasText: "Safety limits" }));
    await staff.getByLabel("Longest ride time").selectOption({ label: "15 minutes" });
    await pause(1500);
    const start = staff.getByRole("button", { name: "Start the ride" });
    await spot(start);
    await pause(1200);
    await start.click();
    await unspot("staff");
  });

  await scene("mood", "2 · Ride<small>How are you feeling today?</small>", async () => {
    await focus("rider");
    await expect(rider.getByRole("heading", { name: /How are you feeling/ })).toBeVisible();
    await pause(4500);
    await rider.getByRole("button", { name: "Happy", exact: true }).click();
  });

  await scene("pedal", "2 · Ride<small>Pedaling becomes a soft glow</small>", async () => {
    await focus("staff", "rider");
    const pedaling = staff.getByRole("region", { name: /Pedaling/ });
    await spot(pedaling);
    // The Up arrow key adds 5 rpm, so the settings can stay closed.
    for (let rpm = 0; rpm < 45; rpm += 5) {
      await staff.locator("body").dispatchEvent("keydown", { key: "ArrowUp" });
      await pause(350);
    }
  });

  await scene(
    "companionSees",
    "2 · Ride<small>The companion can cheer them on</small>",
    async () => {
      await unspot("staff");
      await focus("companion");
      await spot(companion.getByText(/Rider.s pedaling/));
      await expect(companion.getByText(/Rider.s pedaling: [34]\d rpm/)).toBeVisible(); // not 0
    },
  );

  await scene("exertion", "2 · Ride<small>How hard does it feel?</small>", async () => {
    await unspot("companion");
    await focus("staff", "rider");
    const ask = staff.getByRole("button", { name: "Ask how hard it feels now" });
    await spot(ask);
    await pause(1500);
    await ask.click();
    await unspot("staff");
    await focus("rider");
    await expect(rider.getByRole("heading", { name: "How hard does this feel?" })).toBeVisible();
    await pause(7000);
    await rider.getByRole("button", { name: "Moderate", exact: true }).click();
  });

  await scene("exertionStaff", "2 · Ride<small>Exertion comes first</small>", async () => {
    await focus("staff");
    await spot(staff.getByRole("heading", { name: "How hard it feels (exertion)" }).locator(".."));
    await expect(staff.getByText(/^Latest: Moderate/)).toBeVisible();
  });

  await scene("poor", "2 · Ride<small>A poor connection: the voice stays</small>", async () => {
    await focus("staff", "rider");
    await spot(staff.getByRole("heading", { name: "Call connection" }).locator(".."));
    await request.post(`${BACKEND}/rooms/${code}/simulate`, { data: { condition: "poor" } });
    await expect(rider.getByTestId("companion-picture")).toBeVisible({ timeout: 30_000 });
  });

  await scene("redFlags", "2 · Ride<small>Red flags: one tap stops the ride</small>", async () => {
    await focus("staff");
    await request.post(`${BACKEND}/rooms/${code}/simulate`, { data: { condition: "off" } });
    await spot(staff.getByRole("group", { name: /Red flags/ }));
  });
  await expect(rider.getByTestId("companion-picture")).toBeHidden({ timeout: 30_000 });

  await scene("finish", "3 · After<small>How do you feel now?</small>", async () => {
    const finish = staff.getByRole("button", { name: "Finish the ride" });
    await spot(finish);
    await pause(2000);
    await finish.click();
    await unspot("staff");
    await focus("staff", "rider");
    const veryHappy = rider.getByRole("button", { name: "Very happy", exact: true });
    await expect(veryHappy).toBeVisible();
    await pause(3000);
    await veryHappy.click();
    await spot(staff.getByRole("link", { name: "Open the session report" }));
  });

  await scene("report", "", async () => {
    await open("report", "/reports/1"); // the 20-minute demo ride (backend/app/seed.py)
    await show(stage, "report");
    const report = stage.frameLocator("#report");
    await report.getByRole("heading", { name: "Ride report" }).waitFor();
    await pause(3500);
    await report
      .locator("html")
      .evaluate(() => document.scrollingElement!.scrollTo({ top: 330, behavior: "smooth" }));
    await pause(6000);
    await report
      .locator("html")
      .evaluate(() => document.scrollingElement!.scrollTo({ top: 0, behavior: "smooth" }));
    await pause(800);
    await spot(report.getByRole("link", { name: "Download CSV" }).locator(".."));
  });

  await scene("end", "", async () => {
    await stage.evaluate(() => document.getElementById("title")!.classList.add("end"));
    await hide(stage, "report");
    await show(stage, "title");
  });

  await context.close(); // finishes writing the video file
  writeFileSync(
    `${OUT}/timeline.json`,
    JSON.stringify({ video: await stage.video()!.path(), timeline }, null, 2),
  );
});

async function hide(stage: Page, id: string) {
  await stage.evaluate((elementId) => {
    document.getElementById(elementId)!.style.display = "none";
  }, id);
}

async function show(stage: Page, id: string) {
  await stage.evaluate((elementId) => {
    document.getElementById(elementId)!.style.display = elementId === "title" ? "flex" : "block";
  }, id);
}
