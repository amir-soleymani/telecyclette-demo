import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { chromium } from "@playwright/test";

// Draws scenery.svg in a browser, saves it as a PNG, and turns it into a
// one-frame .y4m video (the only format Chrome's fake camera reads).
export default async function makeFakeCamera() {
  mkdirSync("test-results", { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await page.goto(`file://${process.cwd()}/screenshots/scenery.svg`);
  await page.screenshot({ path: "test-results/scenery.png" });
  await browser.close();
  execFileSync("ffmpeg", [
    "-y",
    "-loglevel",
    "error",
    "-i",
    "test-results/scenery.png",
    "-pix_fmt",
    "yuv420p",
    "test-results/scenery.y4m",
  ]);
}
