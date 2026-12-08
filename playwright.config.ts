import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "test/e2e",
  outputDir:
    process.env.PLAYWRIGHT_OUTPUT_DIR || "/tmp/playlist-playwright-results",
  use: {
    baseURL: process.env.PLAYWRIGHT_BASE_URL || "http://localhost:3000",
    channel: "chrome",
    viewport: { width: 1440, height: 1000 },
  },
  reporter: "list",
});
