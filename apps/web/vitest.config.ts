import { defineConfig } from "vitest/config";

// Two projects, picked by file name: `*.dom.test.*` gets a browser-like DOM (happy-dom),
// every other test stays in node (pure TS plus renderToString) and stays fast.
export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: "node",
          include: ["src/**/*.test.{ts,tsx}", "scripts/**/*.test.ts"],
          exclude: ["**/*.dom.test.*", "**/node_modules/**"],
          environment: "node",
        },
      },
      {
        test: {
          name: "dom",
          include: ["src/**/*.dom.test.{ts,tsx}"],
          environment: "happy-dom",
        },
      },
    ],
  },
});
