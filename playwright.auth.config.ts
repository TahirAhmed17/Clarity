import { readFileSync } from "node:fs";
import { defineConfig, devices } from "@playwright/test";

/**
 * REAL-AUTH end-to-end tests (Phase 1) against the isolated local Supabase stack.
 *   1. npm run e2e:auth:stack     (starts project "clarity-e2e" on ports 584xx; never the dev database)
 *   2. npm run test:e2e:auth      (builds, then runs these specs)
 * Emails (confirmation, password reset) are read from the stack's local mail catcher.
 */
function loadStackEnv(): Record<string, string> {
  try {
    const text = readFileSync(".e2e-supabase/.env.e2e", "utf8");
    return Object.fromEntries(
      text
        .split(/\r?\n/)
        .filter((l) => l.includes("="))
        .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]),
    );
  } catch {
    throw new Error("The isolated auth stack isn't running. Start it with `npm run e2e:auth:stack`.");
  }
}

const stack = loadStackEnv();
for (const [k, v] of Object.entries(stack)) process.env[k] ??= v; // specs read E2E_MAIL_URL / E2E_DATABASE_URL
const PORT = 3400;

export default defineConfig({
  testDir: "e2e-auth",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  forbidOnly: !!process.env.CI,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  reporter: [["list"]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: `npx next start -p ${PORT}`,
    url: `http://localhost:${PORT}/api/health`,
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      DATA_MODE: "database",
      DATABASE_URL: stack.E2E_DATABASE_URL,
      SUPABASE_URL: stack.E2E_SUPABASE_URL,
      SUPABASE_ANON_KEY: stack.E2E_SUPABASE_ANON_KEY,
      APP_URL: `http://localhost:${PORT}`,
      GOOGLE_AUTH_ENABLED: "true",
      AI_ENGINE: "mock",
      EVIDENCE_EMBEDDINGS: "off",
      REVIEWER_ACCESS_CODE: "e2e-reviewer-code",
      SESSION_SECRET: "e2e-session-secret-for-tests-only-0123456789",
    },
  },
});
