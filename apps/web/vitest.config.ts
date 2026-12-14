import { defineConfig } from "vitest/config";

// Node only: pure TS plus renderToString for pages. Browser tests come with screens (B97+).
export default defineConfig({
  test: { include: ["src/**/*.test.{ts,tsx}"], environment: "node" },
});
