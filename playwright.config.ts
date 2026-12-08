import { defineConfig } from "@playwright/test";

const port = 3041;
const baseURL = `http://127.0.0.1:${port}`;
export default defineConfig({
  testDir: "./tests/e2e", timeout: 45000, fullyParallel: false, workers: 1,
  use: { baseURL, channel: process.env.PLAYWRIGHT_CHANNEL || undefined, trace: "retain-on-failure" },
  webServer: { command: `npm run dev -- --hostname 127.0.0.1 --port ${port}`, url: baseURL, reuseExistingServer: true, timeout: 90000 },
});
