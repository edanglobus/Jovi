import { defineConfig } from "vitest/config";

// API tests against a real Postgres (`pnpm test:db`, spec 2026-12-14-2030-db-api-tests).
// Never skips: with no database it fails, so a green run always means the tests ran.
if (!process.env.TEST_DATABASE_URL) {
  throw new Error(
    "TEST_DATABASE_URL is not set. pnpm test:db needs a Postgres superuser url, e.g. postgres:///postgres?host=/var/run/postgresql",
  );
}

export default defineConfig({
  test: {
    include: ["src/**/*.db.test.ts"],
    // One file at a time: each starts its own database and runs every migration.
    fileParallelism: false,
    testTimeout: 60_000,
    hookTimeout: 120_000,
  },
});
