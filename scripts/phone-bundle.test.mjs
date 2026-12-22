// Spec: agent-os/specs/2026-12-22-2304-phone-bundle-check
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, describe, it } from "node:test";
import { fileURLToPath } from "node:url";

// Loaded per test, so a missing module fails each test with its own reason.
const phoneBundle = () => import("./phone-bundle.mjs");
const script = fileURLToPath(new URL("./phone-bundle.mjs", import.meta.url));

const folder = mkdtempSync(join(tmpdir(), "jovi-phone-bundle-"));
after(() => rmSync(folder, { recursive: true, force: true }));

let count = 0;
/** A folder as `expo export` leaves it: `platforms` is { ios: { js, assets: { name: bytes } } }. */
function exported(platforms) {
  const out = join(folder, `export-${count++}`);
  const write = (path, bytes) => {
    mkdirSync(dirname(join(out, path)), { recursive: true });
    writeFileSync(join(out, path), Buffer.alloc(bytes));
  };
  const fileMetadata = {};
  for (const [platform, { js, assets = {} }] of Object.entries(platforms)) {
    const bundle = `_expo/static/js/${platform}/entry.hbc`;
    write(bundle, js);
    for (const [name, bytes] of Object.entries(assets)) write(`assets/${name}`, bytes);
    fileMetadata[platform] = {
      bundle,
      assets: Object.keys(assets).map((name) => ({ path: `assets/${name}`, ext: "png" })),
    };
  }
  writeFileSync(join(out, "metadata.json"), JSON.stringify({ version: 0, fileMetadata }));
  return out;
}

const both = (ios, android = ios) => exported({ ios: { js: ios }, android: { js: android } });

function check(base, head, prBody = "") {
  const summary = join(folder, `summary-${count++}.md`);
  const run = spawnSync(process.execPath, [script, base, head], {
    encoding: "utf8",
    env: { PATH: process.env.PATH, PR_BODY: prBody, GITHUB_STEP_SUMMARY: summary },
  });
  return { status: run.status, output: run.stdout + run.stderr, summary };
}

describe("phone bundle size", () => {
  it("Given an export, when it is measured, then each platform's size is its JS bundle plus its own assets, each file once", async () => {
    const { measure } = await phoneBundle();
    const out = exported({
      ios: { js: 1000, assets: { shared: 10, "only-ios": 5 } },
      android: { js: 2000, assets: { shared: 10 } },
    });
    const metadata = JSON.parse(readFileSync(join(out, "metadata.json"), "utf8"));
    metadata.fileMetadata.ios.assets.push({ path: "assets/shared", ext: "png" });
    writeFileSync(join(out, "metadata.json"), JSON.stringify(metadata));

    assert.deepEqual(measure(out), { ios: 1015, android: 2010 });
  });

  it("Given a platform exactly 10% bigger than the base, or smaller, when compared, then it passes", () => {
    const result = check(both(1000), both(1100, 900));

    assert.equal(result.status, 0, result.output);
    assert.doesNotMatch(result.output, /::(error|warning)/);
  });

  it("Given one platform more than 10% bigger, when compared, then the check fails and says how to let it through", () => {
    for (const head of [both(1101, 1000), both(1000, 1101)]) {
      const result = check(both(1000), head);

      assert.equal(result.status, 1, result.output);
      assert.match(result.output, /^::error.*Bundle-size: <reason>.*re-run/m);
    }
  });

  it("Given a jump and a line `Bundle-size: <reason>` in the PR body, when compared, then it passes with a warning that shows the reason", () => {
    const body =
      "## What and why\r\n\r\nBundle-size: the map library, 100% needed\r\nLane: web\r\n";

    const result = check(both(1000), both(2000), body);

    assert.equal(result.status, 0, result.output);
    assert.match(result.output, /^::warning.*the map library, 100%25 needed$/m);
    assert.match(readFileSync(result.summary, "utf8"), /the map library, 100% needed/);
  });

  it("Given that line is empty, inside an HTML comment, still the placeholder or in the middle of a sentence, then it does not count", () => {
    const bodies = [
      "Bundle-size:\nLane: web",
      "Bundle-size:   \r\n\r\nLane: web",
      "<!-- \nBundle-size: a reason\n-->",
      "Bundle-size: <reason>",
      "Bundle-size: `<reason>`",
      "Bundle-size: <!-- why -->",
      "Add `Bundle-size: a reason` to let it through",
    ];

    for (const body of bodies) {
      const result = check(both(1000), both(2000), body);
      assert.equal(result.status, 1, JSON.stringify(body));
      assert.match(result.output, /^::error.*more than 10%25/m);
    }
  });

  it("Given no base size, when compared, then it fails, unless the PR body has the line", () => {
    const missing = join(folder, "no-such-export");

    const failed = check(missing, both(1000));
    assert.equal(failed.status, 1, failed.output);
    assert.match(failed.output, /^::error.*base/m);
    assert.equal(check(missing, both(1000), "Bundle-size: fixes the broken base").status, 0);

    const onlyIos = exported({ ios: { js: 1000 } });
    assert.equal(check(onlyIos, both(1000)).status, 1);
  });

  it("Given a PR export with a platform missing, when compared, then it fails even with the line", () => {
    const heads = [exported({ ios: { js: 1000 } }), join(folder, "no-such-export")];

    for (const head of heads) {
      const result = check(both(1000), head, "Bundle-size: a reason");
      assert.equal(result.status, 1, result.output);
      assert.match(result.output, /^::error.*android/m);
    }
  });

  it("Given a job summary file, when the check runs, then the sizes are written there", () => {
    const { summary } = check(both(6_000_000, 5_000_000), both(6_300_000, 5_000_000));

    const text = readFileSync(summary, "utf8");
    assert.match(text, /\| ios \| 6\.00 MB \| 6\.30 MB \| \+5\.0% \| ok \|/);
    assert.match(text, /\| android \| 5\.00 MB \| 5\.00 MB \| 0\.0% \| ok \|/);
  });
});

describe("phone-bundle workflow", () => {
  const workflow = () =>
    readFileSync(new URL("../.github/workflows/phone-bundle.yml", import.meta.url), "utf8");
  /** The workflow's steps as text, by name. */
  const steps = () =>
    Object.fromEntries(
      workflow()
        .split(/^ {6}- /m)
        .slice(1)
        .map((step) => [step.match(/^name: (.*)$/m)?.[1] ?? step.split("\n")[0], step]),
    );

  it("Given phone-bundle.yml, when it is read, then it runs only on PRs into pre-develop that touch the phone app, the packages, the lockfile or the toolchain", () => {
    const triggers = workflow().match(/^on:\n([\s\S]*?)^concurrency:/m)[1];

    assert.match(triggers, /^ {2}pull_request:\n {4}branches: \[pre-develop\]\n {4}paths:\n/);
    assert.equal(triggers.match(/^ {2}\w+:/gm).length, 1);
    const paths = [...triggers.matchAll(/^ {6}- "?([^"\n]+)"?$/gm)].map(([, path]) => path);
    assert.deepEqual(paths, [
      "apps/mobile/**",
      "packages/**",
      "pnpm-lock.yaml",
      "pnpm-workspace.yaml",
      "package.json",
      ".nvmrc",
      "scripts/phone-bundle.mjs",
      ".github/workflows/phone-bundle.yml",
      // The web door never reaches the phone (`@source not "./web"`, and no phone file imports it).
      "!packages/ui/src/web/**",
      "!packages/ui/visual/**",
      "!packages/ui/.storybook/**",
      "!**/*.stories.tsx",
      "!**/*.test.ts",
      "!**/*.test.tsx",
      "!**/*.md",
    ]);
  });

  it("Given phone-bundle.yml, when it is read, then it exports iOS and Android of the PR and of its base in the same job with a clean cache", () => {
    const named = steps();
    const head = named["Export the PR"];
    const base = named["Export the base, on the same machine"];

    assert.equal(workflow().match(/runs-on:/g).length, 1);
    assert.match(workflow(), /fetch-depth: 2/);
    assert.match(base, /git checkout [^\n]*HEAD\^1\n[\s\S]*pnpm install --frozen-lockfile/);
    for (const step of [head, base]) {
      assert.match(step, /expo export --clear --platform ios --platform android/);
    }
  });

  it("Given phone-bundle.yml, when it is read, then only the base's steps may fail, it uses no secret and its token can only read", () => {
    const mayFail = Object.entries(steps()).filter(([, step]) => /continue-on-error/.test(step));

    assert.deepEqual(
      mayFail.map(([name]) => name),
      ["Export the base, on the same machine"],
    );
    assert.doesNotMatch(workflow(), /\|\| true|secrets\.|environment:|pull_request_target|: write/);
    assert.match(workflow(), /^permissions:\n {2}contents: read\n {2}pull-requests: read\n/m);
  });
});
