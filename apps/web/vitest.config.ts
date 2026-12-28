import { defineConfig } from "vitest/config";

/** The page tests. */
export const dom = {
  name: "dom",
  include: ["src/**/*.dom.test.{ts,tsx}"],
  environment: "happy-dom",
  runner: "./test/steady-runner.ts",
  setupFiles: ["./test/dom-setup.ts"],
};

// Two projects, picked by file name: `*.dom.test.*` gets a browser-like DOM (happy-dom),
// every other test stays in node (pure TS plus renderToString) and stays fast.
export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: "node",
          include: ["src/**/*.test.{ts,tsx}", "scripts/**/*.test.ts", "test/**/*.test.ts"],
          exclude: ["**/*.dom.test.*", "**/node_modules/**"],
          environment: "node",
        },
      },
      { test: dom },
    ],
  },
});
