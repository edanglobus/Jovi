import { defineConfig } from "vitest/config";

// Coverage floor. Raise it as real code lands; money and permission code must hit 100% branches.
export default defineConfig({
  test: {
    coverage: {
      provider: "v8",
      include: ["src/**/*.ts"],
      exclude: ["src/**/*.test.ts", "src/server.ts", "src/**/index.ts", "src/**/port.ts"],
      thresholds: { lines: 80, branches: 80, functions: 80, statements: 80 },
    },
  },
});
