import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { isPhoneMetric } from "./baseline.mjs";

const baselineUrl = new URL("./baseline.json", import.meta.url);
const readmeUrl = new URL("./README.md", import.meta.url);

function readBaseline() {
  assert.ok(
    existsSync(baselineUrl),
    "run pnpm perf:web --save to write scripts/perf/baseline.json",
  );
  return JSON.parse(readFileSync(baselineUrl, "utf8"));
}

describe("baseline file", () => {
  it("given the committed scripts/perf/baseline.json, when it is read, then it has web.jsGzipBytes, web.cssGzipBytes, web.jsRawBytes, web.cssRawBytes and web.lcpMs.median above 0, measuredAt as a UTC ISO time, the commit, the chromium version and the throttle settings (run)", () => {
    const baseline = readBaseline();

    for (const key of ["jsGzipBytes", "cssGzipBytes", "jsRawBytes", "cssRawBytes"]) {
      assert.ok(Number.isInteger(baseline.web[key]) && baseline.web[key] > 0, `web.${key}`);
    }
    assert.ok(baseline.web.lcpMs.median > 0, "web.lcpMs.median");
    assert.match(baseline.measuredAt, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{3})?Z$/);
    assert.equal(
      new Date(baseline.measuredAt).toISOString().slice(0, 19),
      baseline.measuredAt.slice(0, 19),
    );
    assert.match(baseline.commit, /^[0-9a-f]{7,40}$/);
    assert.match(baseline.chromium, /\d+\.\d+/);
    assert.deepEqual(
      {
        viewport: baseline.throttle.viewport,
        cpuSlowdown: baseline.throttle.cpuSlowdown,
        rttMs: baseline.throttle.rttMs,
        downKbps: baseline.throttle.downKbps,
        upKbps: baseline.throttle.upKbps,
        cache: baseline.throttle.cache,
        loads: baseline.throttle.loads,
        path: baseline.throttle.path,
      },
      {
        viewport: { width: 390, height: 844 },
        cpuSlowdown: 4,
        rttMs: 150,
        downKbps: 1600,
        upKbps: 750,
        cache: false,
        loads: 5,
        path: "/login",
      },
    );
  });

  it('given the phone measures phone.coldStartMs and phone.jobListFps in baseline.json, when they are read, then each is either a number with device and build named, or null with how: "manual"; no other shape is accepted', () => {
    const good = [
      { value: 820, device: "Pixel 8", build: "1.4.0 (release)" },
      { value: null, how: "manual" },
    ];
    const bad = [
      820,
      null,
      { value: 820 },
      { value: 820, device: "Pixel 8" },
      { value: 820, build: "1.4.0" },
      { value: 820, device: "", build: "1.4.0" },
      { value: "820", device: "Pixel 8", build: "1.4.0" },
      { value: null },
      { value: null, how: "auto" },
      { value: Number.NaN, device: "Pixel 8", build: "1.4.0" },
    ];

    const baseline = readBaseline();

    for (const entry of good) assert.equal(isPhoneMetric(entry), true, JSON.stringify(entry));
    for (const entry of bad) assert.equal(isPhoneMetric(entry), false, JSON.stringify(entry));
    assert.equal(isPhoneMetric(baseline.phone.coldStartMs), true, "phone.coldStartMs");
    assert.equal(isPhoneMetric(baseline.phone.jobListFps), true, "phone.jobListFps");
  });

  it("given scripts/perf/README.md, when it is read, then it has the manual steps for phone cold start (release build, median of 5, Android am start -W, iOS Instruments App Launch) and job list fps (dumpsys gfxinfo or Perf Monitor), and how to save them into baseline.json", () => {
    assert.ok(existsSync(readmeUrl), "scripts/perf/README.md is missing");

    const readme = readFileSync(readmeUrl, "utf8");

    for (const words of [
      /cold start/i,
      /release build/i,
      /median of 5/i,
      /am start -W/,
      /Instruments/,
      /App Launch/,
      /job list/i,
      /fps/i,
      /dumpsys gfxinfo/,
      /Perf Monitor/,
      /baseline\.json/,
      /phone\.coldStartMs/,
      /phone\.jobListFps/,
    ]) {
      assert.match(readme, words);
    }
  });
});
