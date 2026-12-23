// Spec: agent-os/specs/2026-12-23-0014-web-split-bundle (Build and size check)
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

const script = fileURLToPath(new URL("./web-bundle.mjs", import.meta.url));
// Loaded per test, so a missing module fails each test with its own reason.
const budget = async () => (await import("./web-bundle.mjs")).BUDGET_BYTES;

const folder = mkdtempSync(join(tmpdir(), "jovi-web-bundle-"));
after(() => rmSync(folder, { recursive: true, force: true }));

const gz = (bytes) => gzipSync(bytes).length;

/** Bytes gzip can't make smaller, whose gzip size is exactly `size`. */
function bytesOfGzip(size) {
  const bytes = randomBytes(size);
  let length = size;
  while (gz(bytes.subarray(0, length)) > size) length -= 1;
  return bytes.subarray(0, length);
}

let count = 0;
/** A build whose first load is exactly `size` bytes gzip, with a big section file beside it. */
function built(size) {
  const dist = join(folder, `dist-${count++}`);
  mkdirSync(join(dist, "assets"), { recursive: true });
  // The big file may miss its size by a few bytes; the small one makes up for it.
  const js = bytesOfGzip(size - 1000);
  const css = bytesOfGzip(size - gz(js));
  writeFileSync(join(dist, "assets/index-abc.js"), js);
  writeFileSync(join(dist, "assets/index-abc.css"), css);
  writeFileSync(join(dist, "assets/money-ghi.js"), randomBytes(500_000));
  writeFileSync(
    join(dist, "index.html"),
    `<script type="module" crossorigin src="/assets/index-abc.js"></script>
    <link rel="stylesheet" crossorigin href="/assets/index-abc.css">`,
  );
  assert.equal(gz(js) + gz(css), size, "the test's own build has the size it asks for");
  return dist;
}

function check(dist) {
  const summary = join(folder, `summary-${count++}.md`);
  const run = spawnSync(process.execPath, [script, dist], {
    encoding: "utf8",
    env: { PATH: process.env.PATH, GITHUB_STEP_SUMMARY: summary },
  });
  return { status: run.status, output: run.stdout + run.stderr, summary };
}

/** The size in the text as bytes (350000, 350,000) or kB (350 kB, 350.0 kB). */
const names = (bytes) =>
  new RegExp(
    `\\b(${bytes}|${bytes.toLocaleString("en-US")}|${Math.round(bytes / 1000)} kB|${(bytes / 1000).toFixed(1)} kB)`,
  );

describe("web bundle size", () => {
  it("Given a first load at the budget, when the check runs, then it passes; one byte more fails with the size, the budget and how to raise it", async () => {
    const max = await budget();

    const atBudget = check(built(max));
    const oneMore = check(built(max + 1));
    const muchMore = check(built(max + 20_000));

    assert.equal(atBudget.status, 0, atBudget.output);
    assert.doesNotMatch(atBudget.output, /::(error|warning)/);
    assert.match(readFileSync(atBudget.summary, "utf8"), names(max));
    assert.equal(oneMore.status, 1, oneMore.output);
    assert.equal(muchMore.status, 1, muchMore.output);
    const error = muchMore.output.match(/^::error.*$/m)?.[0] ?? "";
    assert.match(error, names(max + 20_000));
    assert.match(error, names(max));
    assert.match(
      error,
      /BUDGET_BYTES.*scripts\/web-bundle\.mjs|scripts\/web-bundle\.mjs.*BUDGET_BYTES/,
    );
  });

  it("Given no build folder, when the check runs, then it fails and says how to build", async () => {
    await budget();

    const result = check(join(folder, "no-such-build"));

    assert.equal(result.status, 1, result.output);
    assert.match(result.output, /pnpm --filter @jovi\/web build/);
  });

  it("Given `ci.yml`, then the `quality` job runs the check after Build", () => {
    const ci = readFileSync(new URL("../.github/workflows/ci.yml", import.meta.url), "utf8");
    const quality = ci.match(/^ {2}quality:\n([\s\S]*?)(?=^ {2}\S)/m)?.[1] ?? "";
    const steps = quality.split(/^ {6}- /m).slice(1);

    const build = steps.findIndex((step) => /run: pnpm build$/m.test(step));
    const size = steps.findIndex((step) =>
      /run: node scripts\/web-bundle\.mjs apps\/web\/dist$/m.test(step),
    );

    assert.ok(build >= 0, "the quality job builds");
    assert.ok(size > build, "the quality job runs scripts/web-bundle.mjs after Build");
    assert.doesNotMatch(steps[size], /continue-on-error|\|\| true/);
  });
});
