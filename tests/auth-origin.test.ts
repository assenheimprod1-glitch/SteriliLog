import { equal } from "node:assert/strict";
import { test } from "node:test";
import { googleAuthOrigin } from "../src/lib/auth-origin";

test("development uses the phone's LAN origin with local app settings", () => {
  const origin = "http://192.168.1.20:3000";
  equal(googleAuthOrigin(origin, { NODE_ENV: "development", NEXT_PUBLIC_APP_URL: "http://localhost:3000" }), origin);
});

test("hosted Google sign-in uses the configured HTTPS site or Vercel production domain", () => {
  const env = { NODE_ENV: "production" as const, VERCEL_PROJECT_PRODUCTION_URL: "sterililog.example.com" };
  equal(googleAuthOrigin("https://sterililog.example.com", {
    ...env, NEXT_PUBLIC_APP_URL: "http://localhost:3000",
  }), "https://sterililog.example.com");
  equal(googleAuthOrigin("https://sterililog.example.org", {
    ...env, NEXT_PUBLIC_APP_URL: "https://sterililog.example.org",
  }), "https://sterililog.example.org");
  equal(googleAuthOrigin("https://sterililog.example.com", {
    NODE_ENV: "production", NEXT_PUBLIC_APP_URL: "http://localhost:3000",
  }), null);
});
