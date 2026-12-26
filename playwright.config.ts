import {defineConfig, devices} from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e",
  forbidOnly: !!process.env.CI,
  timeout: 60000,
  retries: 0,
  // The suite shares demo projects and tests that change room membership.
  workers: 1,
  reporter: process.env.CI ? "list" : [["html", {open: "never"}]],
  use: {
    baseURL: process.env.PLAYWRIGHT_BASE_URL || "http://localhost:3000",
    serviceWorkers: "block",
    locale: "en-US",
    trace: "off"
  },
  projects: [
    {name: "setup", testMatch: /auth\.setup\.ts$/},
    {
      name: "chromium",
      dependencies: ["setup"],
      use: {...devices["Desktop Chrome"]}
    }
  ]
});
