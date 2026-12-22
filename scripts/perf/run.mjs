// pnpm perf:web (B337): bundle size, LCP and /login screenshots of the built web.
// Builds nothing: run `pnpm --filter @jovi/web build` first. Chromium only from
// PLAYWRIGHT_CHROMIUM_PATH (never downloaded). Serves apps/web/dist on 127.0.0.1, aborts every
// /v1 and other-origin request, loads /login signed out. Never reads .env.
// --save writes scripts/perf/baseline.json and the spec's visuals/before/ screenshots.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { extname, join, normalize, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { manualPhoneMetric } from "./baseline.mjs";
import { measureBundle } from "./bundle.mjs";
import { createRequestGuard } from "./guard.mjs";
import { summarizeLcp } from "./lcp.mjs";
import { lcpSettings } from "./settings.mjs";

const root = fileURLToPath(new URL("../..", import.meta.url));
const dist = join(root, "apps/web/dist");
const beforeShots = join(root, "agent-os/specs/2026-12-22-0200-ui-v4-spikes/visuals/before");
const outDir = join(root, "scripts/perf/out");
const types = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".woff2": "font/woff2",
};

/** Static server for dist; unknown paths get index.html (the web is a single page app). */
function serve(folder) {
  const server = createServer((req, res) => {
    const path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname));
    let file = join(folder, path);
    if (!file.startsWith(folder + sep) || !existsSync(file) || statSync(file).isDirectory()) {
      file = join(folder, "index.html");
    }
    res.setHeader("content-type", types[extname(file)] ?? "application/octet-stream");
    res.setHeader("cache-control", "no-store");
    res.end(readFileSync(file));
  });
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => resolve(server));
  });
}

/** One cold load of the page under the mobile throttle; the last LCP entry in ms, or null. */
async function loadOnce(browser, url, origin, guard) {
  // Cold loads only: a shared context would keep cache and storage between loads
  if (!lcpSettings.freshContextPerLoad)
    throw new Error("lcpSettings.freshContextPerLoad must be true");
  const context = await browser.newContext({
    viewport: lcpSettings.viewport,
    storageState: lcpSettings.storageState,
  });
  try {
    const page = await context.newPage();
    await page.route("**/*", (route) => guard.handle(route));
    const cdp = await context.newCDPSession(page);
    await cdp.send("Network.enable");
    await cdp.send("Network.setCacheDisabled", { cacheDisabled: !lcpSettings.cache });
    await cdp.send("Network.emulateNetworkConditions", {
      offline: false,
      latency: lcpSettings.rttMs,
      downloadThroughput: (lcpSettings.downKbps * 1000) / 8,
      uploadThroughput: (lcpSettings.upKbps * 1000) / 8,
    });
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: lcpSettings.cpuSlowdown });
    await page.goto(url, { waitUntil: "networkidle", timeout: 120_000 });
    return await page.evaluate(
      () =>
        new Promise((resolve) => {
          let last = null;
          new PerformanceObserver((list) => {
            last = list.getEntries().at(-1).startTime;
          }).observe({ type: "largest-contentful-paint", buffered: true });
          setTimeout(() => resolve(last), 1500);
        }),
    );
  } catch (error) {
    console.error(`load failed: ${error.message.split("\n")[0]} (${origin})`);
    return null;
  } finally {
    await context.close();
  }
}

async function screenshot(browser, origin, shot, folder) {
  const context = await browser.newContext({ viewport: shot.viewport, deviceScaleFactor: 1 });
  try {
    const guard = createRequestGuard(origin);
    const page = await context.newPage();
    await page.route("**/*", (route) => guard.handle(route));
    await page.goto(`${origin}${shot.path}`, { waitUntil: "networkidle" });
    await page.screenshot({ path: join(folder, shot.file) });
  } finally {
    await context.close();
  }
}

async function main(args) {
  const chromiumPath = process.env.PLAYWRIGHT_CHROMIUM_PATH;
  if (!chromiumPath || !existsSync(chromiumPath) || !statSync(chromiumPath).isFile()) {
    console.error(
      "Set PLAYWRIGHT_CHROMIUM_PATH to a Chromium binary (the run never downloads a browser).",
    );
    return 1;
  }
  const save = args.includes("--save");
  const bundle = measureBundle(dist);
  // Loaded only now: no browser path, no Playwright. Borrowed from packages/ui, so it is the
  // repo's pinned Playwright and the root needs no new dependency (no lockfile change)
  const { chromium } = createRequire(join(root, "packages/ui/package.json"))("@playwright/test");
  const server = await serve(dist);
  const origin = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({ executablePath: chromiumPath });
  try {
    const guard = createRequestGuard(origin);
    const readings = [];
    for (let load = 0; load < lcpSettings.loads; load += 1) {
      readings.push(await loadOnce(browser, `${origin}${lcpSettings.path}`, origin, guard));
    }
    const lcpMs = summarizeLcp(readings);
    const folder = save ? beforeShots : join(outDir, "shots");
    mkdirSync(folder, { recursive: true });
    for (const shot of lcpSettings.screenshots) await screenshot(browser, origin, shot, folder);
    const { viewport, cpuSlowdown, rttMs, downKbps, upKbps, cache, loads, path } = lcpSettings;
    const result = {
      measuredAt: new Date().toISOString(),
      commit: execFileSync("git", ["rev-parse", "--short", "HEAD"], {
        cwd: root,
        encoding: "utf8",
      }).trim(),
      chromium: browser.version(),
      throttle: {
        viewport,
        cpuSlowdown,
        rttMs,
        downKbps,
        upKbps,
        cache,
        loads,
        path,
        method: "devtools",
      },
      web: {
        ...bundle,
        lcpMs,
        lcpReadingsMs: readings.map((r) => (r === null ? null : Math.round(r))),
        blockedRequests: guard.blockedCount,
      },
      phone: { coldStartMs: manualPhoneMetric(), jobListFps: manualPhoneMetric() },
    };
    mkdirSync(outDir, { recursive: true });
    const runFile = join(outDir, `run-${result.measuredAt.replaceAll(":", "-")}.json`);
    writeFileSync(runFile, `${JSON.stringify(result, null, 2)}\n`);
    if (save)
      writeFileSync(
        join(root, "scripts/perf/baseline.json"),
        `${JSON.stringify(result, null, 2)}\n`,
      );
    console.warn(
      `web: js ${bundle.jsGzipBytes} B gzip, css ${bundle.cssGzipBytes} B gzip, LCP median ${lcpMs.median} ms (${lcpMs.count} loads)`,
    );
    console.warn(
      `run saved: ${runFile}${save ? " (and baseline.json)" : ""}; screenshots: ${folder}`,
    );
    return 0;
  } finally {
    await browser.close();
    server.close();
  }
}

process.exitCode = await main(process.argv.slice(2));
