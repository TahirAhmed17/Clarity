import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    testTimeout: 30000,
    // Pin the synthetic wearables so tests stay deterministic (the demo anchors them to yesterday).
    env: { NODE_ENV: "test", SEED_ANCHOR_DATE: "2026-10-20", SEED_WEARABLE_DAYS: "14" },
  },
});
