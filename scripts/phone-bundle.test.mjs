// Specs: agent-os/specs/2026-12-22-2304-phone-bundle-check and 2026-12-23-0851-phone-app-size
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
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

const LIMIT_FILE = "apps/mobile/bundle-limit.json";

/** A checkout with only the limit file, as text. No file when `text` is undefined. */
function checkout(text) {
  const out = join(folder, `checkout-${count++}`);
  mkdirSync(join(out, dirname(LIMIT_FILE)), { recursive: true });
  if (text !== undefined) writeFileSync(join(out, LIMIT_FILE), text);
  return out;
}

const limitOf = (maxBytes) => JSON.stringify({ maxBytes });

/**
 * Runs the check from the PR's checkout. `limit` and `baseLimit` are the texts of the limit files,
 * undefined for no file. By default the limit is far away, and the same in both.
 */
function check(base, head, prBody = "", limits = {}) {
  const { limit, baseLimit } = { limit: limitOf(1e9), baseLimit: limitOf(1e9), ...limits };
  const summary = join(folder, `summary-${count++}.md`);
  const run = spawnSync(
    process.execPath,
    [script, base, head, join(checkout(baseLimit), LIMIT_FILE)],
    {
      cwd: checkout(limit),
      encoding: "utf8",
      env: { PATH: process.env.PATH, PR_BODY: prBody, GITHUB_STEP_SUMMARY: summary },
    },
  );
  return { status: run.status, output: run.stdout + run.stderr, summary };
}

/** The same limit in the PR and its base. */
const sameLimit = (maxBytes) => ({ limit: limitOf(maxBytes), baseLimit: limitOf(maxBytes) });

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

describe("phone bundle fixed limit", () => {
  const REASON = "Bundle-size: the map library";

  it("Given `apps/mobile/bundle-limit.json`, when it is read, then it holds one whole number, `maxBytes`, and nothing else", () => {
    const text = readFileSync(new URL(`../${LIMIT_FILE}`, import.meta.url), "utf8");

    const limit = JSON.parse(text);

    assert.deepEqual(Object.keys(limit), ["maxBytes"]);
    assert.ok(Number.isSafeInteger(limit.maxBytes) && limit.maxBytes > 0, text);
  });

  it("Given a platform exactly at the limit, when checked, then it passes", () => {
    const atLimit = check(both(990), both(1000), "", sameLimit(1000));
    const aByteOver = check(both(990), both(1000), "", sameLimit(999));

    assert.equal(atLimit.status, 0, atLimit.output);
    assert.doesNotMatch(atLimit.output, /::(error|warning)/);
    assert.equal(aByteOver.status, 1, "the edge is the limit itself");
  });

  it("Given one platform a byte over the limit and bigger than its base, when checked, then it fails and says to cut or to raise `maxBytes` with a `Bundle-size: <reason>` line", () => {
    for (const [platform, head] of [
      ["ios", both(1001, 1000)],
      ["android", both(1000, 1001)],
    ]) {
      const result = check(both(1000), head, "", sameLimit(1000));

      assert.equal(result.status, 1, result.output);
      const error = result.output.match(/^::error.*$/m)?.[0];
      assert.match(error, new RegExp(platform));
      assert.match(error, /\bcut\b/i);
      assert.match(error, /raise.*maxBytes.*Bundle-size: <reason>/);
    }
  });

  it("Given a platform over the limit and a line `Bundle-size: <reason>` but the same limit, when checked, then it still fails", () => {
    const result = check(both(1000), both(1001), REASON, sameLimit(1000));

    assert.equal(result.status, 1, result.output);
    assert.match(result.output, /^::error.*maxBytes/m);
  });

  it("Given a platform over the limit that is not bigger than its base, when checked, then it passes with a warning", () => {
    for (const head of [both(1100), both(1050)]) {
      const result = check(both(1100), head, "", sameLimit(1000));

      assert.equal(result.status, 0, result.output);
      assert.match(result.output, /^::warning.*limit/m);
      assert.doesNotMatch(result.output, /::error/);
    }
  });

  it("Given a platform over the limit and no base size, when checked, then it fails, even with the line", () => {
    const missing = join(folder, "no-such-export");

    for (const body of ["", REASON]) {
      const result = check(missing, both(1001), body, sameLimit(1000));

      assert.equal(result.status, 1, result.output);
      assert.match(result.output, /^::error.*limit/m);
    }
  });

  it("Given a PR that raises `maxBytes` without the line, when checked, then it fails, also when the bundle fits", () => {
    const raised = { limit: limitOf(1001), baseLimit: limitOf(1000) };

    for (const head of [both(1001), both(900)]) {
      const result = check(both(1000), head, "", raised);

      assert.equal(result.status, 1, result.output);
      assert.match(result.output, /^::error.*maxBytes.*Bundle-size: <reason>/m);
    }
  });

  it("Given a PR that raises `maxBytes` with the line, when checked, then it passes with a warning that shows both limits and the reason", () => {
    const raised = { limit: limitOf(5_600_000), baseLimit: limitOf(5_400_000) };

    const result = check(both(5_300_000), both(5_500_000), REASON, raised);

    assert.equal(result.status, 0, result.output);
    const warning = result.output.match(/^::warning.*$/m)?.[0] ?? "";
    // In MB or in bytes.
    assert.match(warning, /5(\.40? MB|,?400,?000)/);
    assert.match(warning, /5(\.60? MB|,?600,?000)/);
    assert.match(warning, /the map library/);
  });

  it("Given a PR that lowers `maxBytes`, or a base with no limit file, when checked, then no line is needed", () => {
    const limit = limitOf(1000);

    const lowered = check(both(900), both(900), "", { limit, baseLimit: limitOf(1001) });
    const first = check(both(900), both(900), "", { limit, baseLimit: undefined });
    const raised = check(both(900), both(900), "", { limit, baseLimit: limitOf(999) });

    for (const result of [lowered, first]) {
      assert.equal(result.status, 0, result.output);
      assert.doesNotMatch(result.output, /::(error|warning)/);
    }
    assert.equal(raised.status, 1, "only a raise needs the line");
  });

  it("Given a missing or broken limit file in the PR, when checked, then it fails and names the file", () => {
    const broken = [
      undefined,
      "",
      "{ maxBytes",
      "null",
      "{}",
      '{ "maxBytes": "5400000" }',
      '{ "maxBytes": 5400000.5 }',
      '{ "maxBytes": -1 }',
    ];

    for (const limit of broken) {
      const result = check(both(1000), both(1000), REASON, { limit });

      assert.equal(result.status, 1, `${limit}: ${result.output}`);
      assert.match(result.output, /^::error.*apps\/mobile\/bundle-limit\.json/m, `${limit}`);
    }
  });

  it("Given a job summary file, when the check runs, then it shows the limit and how much is left per platform", () => {
    const head = both(5_100_000, 5_200_000);

    const { summary } = check(both(5_100_000), head, "", sameLimit(5_400_000));

    const text = readFileSync(summary, "utf8");
    assert.match(text, /5\.40 MB/);
    assert.match(text, /^\| ios \|.*\b0\.30 MB/m);
    assert.match(text, /^\| android \|.*\b0\.20 MB/m);
  });

  it("Given a platform more than 10% bigger than its base but under the limit, when checked, then it fails as before, and the line lets it through", () => {
    const failed = check(both(1000), both(1101), "", sameLimit(2000));
    const allowed = check(both(1000), both(1101), REASON, sameLimit(2000));

    assert.equal(failed.status, 1, failed.output);
    assert.match(failed.output, /^::error.*more than 10%25 bigger/m);
    assert.equal(allowed.status, 0, allowed.output);
    assert.match(allowed.output, /^::warning.*the map library/m);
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

    assert.match(
      triggers,
      /^ {2}pull_request:\n {4}branches: \[pre-develop\]\n {4}types: \[opened, synchronize, reopened, ready_for_review\]\n {4}paths:\n/,
    );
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

  it("Given phone-bundle.yml, when it is read, then both exports use `--source-maps`", () => {
    const named = steps();

    for (const name of ["Export the PR", "Export the base, on the same machine"]) {
      assert.match(named[name], /expo export [^\n]*--source-maps\b/, name);
    }
  });

  it("Given phone-bundle.yml, when it is read, then the base's limit is copied before the base's install and given to the compare step", () => {
    const named = steps();
    const compare = named["Compare the sizes"];

    const kept = compare.match(
      /phone-bundle\.mjs "\$RUNNER_TEMP\/base" "\$RUNNER_TEMP\/head" "\$RUNNER_TEMP\/([^"]+)"/,
    )?.[1];
    assert.ok(kept, "the compare step gets the base's limit as its third argument");
    const copy = named["Export the base, on the same machine"].match(
      /git checkout [^\n]*HEAD\^1\n([\s\S]*?)^ *pnpm install/m,
    )[1];

    // Run as GitHub does (`bash -e`): a base with no limit file must not stop its export.
    for (const text of [limitOf(1000), undefined]) {
      const temp = join(folder, `runner-${count++}`);
      mkdirSync(temp);
      const run = spawnSync("bash", ["-e", "-c", copy], {
        cwd: checkout(text),
        encoding: "utf8",
        env: { PATH: process.env.PATH, RUNNER_TEMP: temp },
      });
      assert.equal(run.status, 0, run.stderr);
      assert.equal(existsSync(join(temp, kept)), text !== undefined);
      if (text) assert.equal(readFileSync(join(temp, kept), "utf8"), text);
    }
  });
});
