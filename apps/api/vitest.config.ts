import { configDefaults, defineConfig } from "vitest/config";

// Coverage floor. Raise it as real code lands; money and permission code must hit 100% branches.
export default defineConfig({
  test: {
    // Tests against a real database run only with `pnpm test:db` (vitest.db.config.ts).
    exclude: [...configDefaults.exclude, "**/*.db.test.ts"],
    coverage: {
      provider: "v8",
      include: ["src/**/*.ts"],
      exclude: [
        "src/**/*.test.ts",
        "src/server.ts",
        "src/**/index.ts",
        "src/**/port.ts",
        // Test helpers, most run only under `pnpm test:db`.
        "src/platform/testing/**",
      ],
      thresholds: { lines: 80, branches: 80, functions: 80, statements: 80 },
    },
  },
});
