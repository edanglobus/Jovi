// Spec: agent-os/specs/2026-12-23-0350-steady-web-tests (acceptance "Under load").
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { it } from "node:test";

const read = (path) => JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url), "utf8"));

it("Given turbo.json, then at most 2 tasks run at once, VITEST_MAX_WORKERS reaches the tests, and pnpm dev still allows its 3 servers", () => {
  const turbo = read("turbo.json");
  const dev = read("package.json").scripts.dev;

  assert.equal(turbo.concurrency, "2");
  assert.ok(turbo.globalPassThroughEnv?.includes("VITEST_MAX_WORKERS"));
  // Turbo refuses servers that never end unless one more task than them can run.
  assert.ok(Number(dev.match(/--concurrency=(\d+)/)?.[1]) > 3, dev);
});
