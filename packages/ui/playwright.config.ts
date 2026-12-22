import { defineConfig, devices } from "@playwright/test";

// Visual tests: every Storybook story is screenshotted and compared to its saved baseline.
// Update baselines on purpose only: pnpm --filter @jovi/ui test:visual --update-snapshots
export default defineConfig({
  testDir: "visual",
  snapshotPathTemplate: "visual/__screenshots__/{arg}{ext}",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: "http://localhost:6007",
    trace: "off",
    // Local sandboxes may provide their own Chromium; CI installs Playwright's.
    ...(process.env.PLAYWRIGHT_CHROMIUM_PATH
      ? { launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH } }
      : {}),
  },
  expect: { toHaveScreenshot: { maxDiffPixelRatio: 0.01, animations: "disabled" } },
  // Phone stories on an iPhone, the web door's `Web/*` stories (ids `web-*`) on a desktop.
  projects: [
    {
      name: "iphone",
      grepInvert: /\bweb-/,
      use: { ...devices["iPhone 15"], defaultBrowserType: "chromium" },
    },
    { name: "desktop", grep: /\bweb-/, use: { ...devices["Desktop Chrome"] } },
  ],
  webServer: {
    command: "pnpm exec http-server storybook-static -p 6007 -s",
    url: "http://localhost:6007",
    reuseExistingServer: !process.env.CI,
  },
});
