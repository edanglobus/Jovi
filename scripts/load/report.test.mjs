import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { makeReport } from "./report.mjs";

/**
 * A k6 summary (handleSummary data) with submetrics tagged by step (requests/s) and call name.
 * steps: [{ rate, p95, errorRate }]; calls: { name: p95 }.
 */
function summary(steps, calls = { "my-schedule": 180, board: 240 }) {
  const metrics = {};
  for (const step of steps) {
    metrics[`http_req_duration{step:${step.rate}}`] = { values: { "p(95)": step.p95 } };
    metrics[`http_req_failed{step:${step.rate}}`] = { values: { rate: step.errorRate } };
    metrics[`http_reqs{step:${step.rate}}`] = { values: { rate: step.rate } };
  }
  for (const [name, p95] of Object.entries(calls)) {
    metrics[`http_req_duration{call:${name}}`] = { values: { "p(95)": p95 } };
  }
  return { metrics };
}

const runner = { users: 1000 };
const stepped = (fail) =>
  [25, 50, 75, 100, 150, 200].map((rate) => ({
    rate,
    p95: fail(rate) ? 420 : 120 + rate,
    errorRate: 0.001,
  }));

describe("report", () => {
  it("says pass at 75 requests/s with p95 250 ms and 0.2% errors and shows p95, error rate, requests/s and p95 per call", () => {
    const data = summary([{ rate: 75, p95: 250, errorRate: 0.002 }]);

    const report = makeReport(data, runner);

    assert.match(report, /pass/i);
    assert.doesNotMatch(report, /\bfail\b/i);
    assert.match(report, /250 ms/);
    assert.match(report, /0\.2\s?%/);
    assert.match(report, /75 requests\/s/);
    assert.match(report, /my-schedule[^\n]*180 ms/);
    assert.match(report, /board[^\n]*240 ms/);
  });

  it("says fail and names the p95 target for p95 350 ms at 75 requests/s", () => {
    const data = summary([{ rate: 75, p95: 350, errorRate: 0.002 }]);

    const report = makeReport(data, runner);

    assert.match(report, /\bfail\b/i);
    assert.match(report, /p95[^\n]*300 ms/i);
  });

  it("says fail and names the error target for 0.8% errors at 75 requests/s", () => {
    const data = summary([{ rate: 75, p95: 250, errorRate: 0.008 }]);

    const report = makeReport(data, runner);

    assert.match(report, /\bfail\b/i);
    assert.match(report, /error[^\n]*0\.5\s?%/i);
  });

  it("makes the capacity number the highest step under 300 ms p95 and 0.5% errors in a stepped run", () => {
    const data = summary(stepped((rate) => rate >= 150));

    const report = makeReport(data, runner);

    assert.match(report, /capacity[^\n]*\b100 requests\/s/i);
    assert.doesNotMatch(report, /capacity[^\n]*\b150 requests\/s/i);
  });

  it("says capacity is below the lowest step with its rate when no step meets the target", () => {
    const data = summary(stepped(() => true));

    const report = makeReport(data, runner);

    assert.match(report, /capacity[^\n]*below the lowest step[^\n]*25 requests\/s/i);
  });

  it("says where it ran (runner or base url host), the seed size and that a runner number is not the cloud number", () => {
    const data = summary([{ rate: 75, p95: 250, errorRate: 0.002 }]);

    const onRunner = makeReport(data, { users: 1000 });
    const onHost = makeReport(data, { users: 20, baseUrl: "https://load.example.com/api" });

    assert.match(onRunner, /runner/i);
    assert.match(onRunner, /1,000 users/);
    assert.match(onRunner, /not the cloud number/i);
    assert.match(onHost, /load\.example\.com/);
    assert.match(onHost, /20 users/);
  });
});
