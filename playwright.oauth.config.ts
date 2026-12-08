import { defineConfig } from "@playwright/test";

const app = "http://127.0.0.1:3042";
const supabase = "http://127.0.0.1:3043";

export default defineConfig({
  testDir: "./tests/oauth", outputDir: "./test-results-oauth", timeout: 60000, workers: 1,
  use: { baseURL: app, channel: process.env.PLAYWRIGHT_CHANNEL || undefined, trace: "retain-on-failure" },
  webServer: [
    { command: "node tests/oauth/provider.mjs", url: supabase + "/health", timeout: 15000 },
    {
      command: "npm run dev -- --hostname 127.0.0.1 --port 3042", url: app + "/login", timeout: 90000,
      env: { NEXT_PUBLIC_APP_URL: app, NEXT_PUBLIC_SUPABASE_URL: supabase, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "test-publishable-key",
        STERILILOG_TEST_DIST: ".next/oauth" },
    },
  ],
});
