import { defineConfig } from "vitest/config";

// The web door and the shared icon name map have unit tests; native components are checked by
// Storybook screenshots (the icon test reads the native Icon file as text only).
export default defineConfig({
  test: {
    include: ["src/web/**/*.test.{ts,tsx}", "src/icons/**/*.test.ts"],
    environment: "node",
  },
});
