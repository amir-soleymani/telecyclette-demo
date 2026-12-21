import { defineConfig, devices } from "@playwright/test";

// Playwright opens a real browser and uses the app like a person would
// ("end-to-end" tests). It starts its own copy of the backend and frontend on
// separate ports, so it doesn't disturb the servers you use while developing.
const FRONTEND = "http://localhost:3100";
const BACKEND = "http://localhost:8100";

// CI installs the Python packages globally; on a laptop they are in .venv.
const python = process.env.CI ? "python" : ".venv/bin/python";

export default defineConfig({
  testDir: "./e2e",
  forbidOnly: !!process.env.CI, // fail if someone leaves a test.only behind
  // The very first camera start can take several seconds.
  expect: { timeout: 15_000 },
  use: {
    baseURL: FRONTEND,
    ...devices["Desktop Chrome"],
    permissions: ["camera", "microphone"],
    launchOptions: {
      // Use Chrome's built-in fake camera (a moving test picture and beeps).
      args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"],
    },
  },
  webServer: [
    {
      // A fresh SQLite database file for every test run (no PostgreSQL needed):
      // delete the old one, create the tables with Alembic, add the demo ride
      // (for the report tests), then start the API.
      command: `rm -f e2e-test.db && ${python} -m alembic upgrade head && ${python} -m app.seed && ${python} -m uvicorn app.main:app --port 8100`,
      cwd: "../backend",
      env: {
        FRONTEND_ORIGINS: FRONTEND,
        DATABASE_URL: "sqlite:///./e2e-test.db",
        // An unanswered exertion question goes away after 3 seconds instead of 30.
        ANSWER_WINDOW_SECONDS: "3",
      },
      url: `${BACKEND}/docs`,
    },
    {
      // Test the finished build, because that is what people will use.
      command: "npm run build && npm run start -- --port 3100",
      env: { NEXT_PUBLIC_API_URL: BACKEND },
      url: FRONTEND,
      timeout: 180_000,
    },
  ],
});
