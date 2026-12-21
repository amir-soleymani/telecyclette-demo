import { defineConfig } from "@playwright/test";
import base from "./playwright.config";

// Takes the README screenshots (npm run screenshots). It starts the same test
// servers as the browser tests, but the fake camera shows a drawn riverside
// path (screenshots/scenery.svg) instead of Chrome's test pattern.
// Needs ffmpeg, to turn the drawing into a video file Chrome can play.
export default defineConfig({
  ...base,
  testDir: "./screenshots",
  globalSetup: "./screenshots/makeFakeCamera.ts",
  use: {
    ...base.use,
    deviceScaleFactor: 2, // sharp pictures on high-resolution screens
    launchOptions: {
      args: [
        "--use-fake-device-for-media-stream",
        "--use-fake-ui-for-media-stream",
        "--use-file-for-fake-video-capture=test-results/scenery.y4m",
      ],
    },
  },
});
