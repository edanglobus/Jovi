import { defineConfig } from "vitest/config";

// Pure TS only (i18n, helpers). Screens are checked by typecheck and, later, by e2e.
export default defineConfig({
  test: {
    include: ["src/**/*.test.ts"],
    environment: "node",
    setupFiles: ["./vitest.setup.ts"],
  },
});
