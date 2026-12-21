import { defineConfig } from "@playwright/test";
import screenshots from "./playwright.screenshots.config";

// Records the demo video (npm run demo-video). Same servers and the same drawn
// fake camera as the screenshots; see demo/demo.spec.ts.
// The test servers take an unanswered question away after 3 seconds; the video
// uses the real 30 seconds, so the question stays while the narration explains it.
const servers = Array.isArray(screenshots.webServer) ? screenshots.webServer : [];
const [backend, ...others] = servers;

export default defineConfig({
  ...screenshots,
  testDir: "./demo",
  webServer: [{ ...backend, env: { ...backend.env, ANSWER_WINDOW_SECONDS: "30" } }, ...others],
  use: { ...screenshots.use, deviceScaleFactor: 1 },
});
