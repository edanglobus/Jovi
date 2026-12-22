import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { createRequestGuard } from "./guard.mjs";
import { lcpSettings } from "./settings.mjs";

const root = fileURLToPath(new URL("../..", import.meta.url));
const specFolder = join(root, "agent-os/specs/2026-12-22-0200-ui-v4-spikes");
const localOrigin = "http://127.0.0.1:4173";

function perfWeb(env) {
  const clean = { ...process.env, ...env };
  if (!("PLAYWRIGHT_CHROMIUM_PATH" in env)) delete clean.PLAYWRIGHT_CHROMIUM_PATH;
  return spawnSync("pnpm", ["--silent", "perf:web"], {
    cwd: root,
    env: clean,
    encoding: "utf8",
    timeout: 60_000,
  });
}

/** A Playwright-like route for one url that records what the guard did. */
function fakeRoute(url) {
  const route = {
    done: null,
    request: () => ({ url: () => url }),
    abort: async () => {
      route.done = "abort";
    },
    continue: async () => {
      route.done = "continue";
    },
    fallback: async () => {
      route.done = "continue";
    },
  };
  return route;
}

/** Width and height from a PNG's IHDR chunk. */
function pngSize(path) {
  const bytes = readFileSync(path);
  assert.equal(bytes.subarray(1, 4).toString("latin1"), "PNG", `${path} is not a PNG`);
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

describe("LCP run", () => {
  it("given no PLAYWRIGHT_CHROMIUM_PATH, or a path with no file, when pnpm perf:web starts, then it stops with a message that says to set it, and downloads no browser", () => {
    const browsers = mkdtempSync(join(tmpdir(), "perf-browsers-"));
    const shared = { PLAYWRIGHT_BROWSERS_PATH: browsers };

    const unset = perfWeb(shared);
    const missing = perfWeb({ ...shared, PLAYWRIGHT_CHROMIUM_PATH: join(browsers, "no-chrome") });

    for (const result of [unset, missing]) {
      assert.notEqual(result.status, 0);
      assert.match(`${result.stdout}${result.stderr}`, /set PLAYWRIGHT_CHROMIUM_PATH/i);
      assert.doesNotMatch(`${result.stdout}${result.stderr}`, /Missing script/i);
    }
    assert.deepEqual(readdirSync(browsers), []);
  });

  it("given the LCP run settings, when they are read, then they are the Lighthouse mobile preset: 390x844, 4x CPU slowdown, 150 ms RTT, 1.6 Mbps down, 750 kbps up, cache off, a fresh browser context per load, 5 loads of /login", () => {
    const settings = lcpSettings;

    assert.deepEqual(settings.viewport, { width: 390, height: 844 });
    assert.equal(settings.cpuSlowdown, 4);
    assert.equal(settings.rttMs, 150);
    assert.equal(settings.downKbps, 1600);
    assert.equal(settings.upKbps, 750);
    assert.equal(settings.cache, false);
    assert.equal(settings.freshContextPerLoad, true);
    assert.equal(settings.loads, 5);
    assert.equal(settings.path, "/login");
  });

  it("given a load of the web during the run, when the page asks for /v1/** or any origin other than the local server, then the request is aborted and counted, so the run sends no real API call and saves no token or business data", async () => {
    const guard = createRequestGuard(localOrigin);
    const page = fakeRoute(`${localOrigin}/login`);
    const script = fakeRoute(`${localOrigin}/assets/index-abc.js`);
    const apiLocal = fakeRoute(`${localOrigin}/v1/me`);
    const apiReal = fakeRoute("https://api.jovi.app/v1/jobs?day=today");
    const font = fakeRoute("https://fonts.googleapis.com/css2?family=Inter");

    for (const route of [page, script, apiLocal, apiReal, font]) await guard.handle(route);

    assert.equal(page.done, "continue");
    assert.equal(script.done, "continue");
    assert.equal(apiLocal.done, "abort");
    assert.equal(apiReal.done, "abort");
    assert.equal(font.done, "abort");
    assert.equal(guard.blockedCount, 3);
  });
});

describe("Screenshots", () => {
  it("given the built web, when pnpm perf:web runs, then /login is saved at 1440x900 and 390x844 as PNGs in visuals/before/ of this folder (run)", () => {
    const wide = join(specFolder, "visuals/before/login-1440x900.png");
    const phone = join(specFolder, "visuals/before/login-390x844.png");

    const found = [wide, phone].filter((path) => existsSync(path));

    assert.deepEqual(found, [wide, phone], "run pnpm perf:web --save to make the screenshots");
    const wideSize = pngSize(wide);
    const phoneSize = pngSize(phone);
    assert.equal(wideSize.width * 900, wideSize.height * 1440);
    assert.equal(wideSize.width % 1440, 0);
    assert.equal(phoneSize.width * 844, phoneSize.height * 390);
    assert.equal(phoneSize.width % 390, 0);
  });
});

describe("Permissions", () => {
  it("no route, table or business data: the run loads only /login from a local server with every API call aborted (line under LCP), and the screenshots hold no user data", async () => {
    const guard = createRequestGuard(localOrigin);
    const api = fakeRoute(`${localOrigin}/v1/businesses/b1/jobs`);

    await guard.handle(api);

    assert.equal(lcpSettings.path, "/login");
    assert.deepEqual(
      lcpSettings.screenshots.map((shot) => shot.path),
      ["/login", "/login"],
    );
    assert.equal(lcpSettings.storageState, undefined);
    assert.equal(api.done, "abort");
    assert.equal(guard.blockedCount, 1);
  });
});
