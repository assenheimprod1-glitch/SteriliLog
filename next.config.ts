import type { NextConfig } from "next";

const config: NextConfig = {
  distDir: process.env.STERILILOG_TEST_DIST || ".next",
  poweredByHeader: false,
  agentRules: false,
  experimental: { agentUpgrade: false },
  devIndicators: false,
  outputFileTracingIncludes: { "/api/reports": ["./src/lib/pdf/fonts/*.ttf"] },
  outputFileTracingExcludes: { "/*": ["./.sterililog-demo/**/*", "./.npm-cache/**/*", "./test-results*/**/*"] },
  async headers() {
    return [
      { source: "/:path*", headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
      ] },
      { source: "/sw.js", headers: [
        { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
        { key: "Content-Security-Policy", value: "default-src 'self'; script-src 'self'" },
      ] },
    ];
  },
};
export default config;
