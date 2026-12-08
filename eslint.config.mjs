import { defineConfig, globalIgnores } from "eslint/config";
import next from "eslint-config-next/core-web-vitals";
import typescript from "eslint-config-next/typescript";

export default defineConfig([
  ...next, ...typescript,
  globalIgnores([".next/**", "test-results/**", "test-results-oauth/**", "playwright-report/**", ".npm-cache/**", ".sterililog-demo/**", "next-env.d.ts"]),
]);
