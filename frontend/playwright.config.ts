import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "e2e",
  outputDir: "../.local/e2e-results",
  timeout: 60000,
  workers: 1,
  use: {
    baseURL: process.env.E2E_URL || "http://127.0.0.1:5173",
    channel: "chrome",
    viewport: { width: 1440, height: 940 },
    actionTimeout: 7000,
  },
});
