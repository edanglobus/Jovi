import { defineConfig } from "vitest/config";

// Only the web door has unit tests; native components are checked by Storybook screenshots.
export default defineConfig({
  test: {
    include: ["src/web/**/*.test.ts"],
    environment: "node",
  },
});
