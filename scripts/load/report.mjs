// Turns a k6 summary into the Markdown report: verdict, capacity number, p95 per call (B180).
// Pure: the run script reads the summary file and writes the report.

/** Target from scale-1000.md, checked at the 75 requests/s step. */
export const target = { rate: 75, p95Ms: 300, errorRate: 0.005 };

const ms = (value) => `${Math.round(value)} ms`;
const percent = (rate) => `${Number((rate * 100).toFixed(2))}%`;
const rps = (rate) => `${Number(rate.toFixed(1))} requests/s`;
const value = (metrics, key, field) => metrics[key]?.values?.[field];

/** Steps found in the summary (submetrics tagged `step`), lowest rate first. */
function readSteps(metrics, stepSeconds) {
  const rates = Object.keys(metrics)
    .map((key) => key.match(/^http_req_duration\{step:(\d+)\}$/)?.[1])
    .filter(Boolean)
    .map(Number)
    .sort((a, b) => a - b);
  return rates.map((rate) => {
    const count = value(metrics, `http_reqs{step:${rate}}`, "count");
    // k6 gives a submetric's rate over the whole run; per step, count over the step is the truth.
    const achieved =
      stepSeconds && count !== undefined
        ? count / stepSeconds
        : (value(metrics, `http_reqs{step:${rate}}`, "rate") ?? 0);
    const p95 = value(metrics, `http_req_duration{step:${rate}}`, "p(95)") ?? 0;
    const errorRate = value(metrics, `http_req_failed{step:${rate}}`, "rate") ?? 0;
    return {
      rate,
      achieved,
      p95,
      errorRate,
      meets: p95 < target.p95Ms && errorRate < target.errorRate,
    };
  });
}

function verdictLine(steps) {
  const step = steps.find((s) => s.rate === target.rate);
  if (!step) return `Verdict: none, this run had no ${target.rate} requests/s step.`;
  if (step.meets) return `Verdict: **pass** at ${target.rate} requests/s.`;
  const reasons = [];
  if (step.p95 >= target.p95Ms) {
    reasons.push(`p95 ${ms(step.p95)} is not under the p95 target of ${target.p95Ms} ms`);
  }
  if (step.errorRate >= target.errorRate) {
    reasons.push(
      `errors ${percent(step.errorRate)} are not under the error target of ${percent(target.errorRate)}`,
    );
  }
  return `Verdict: **fail** at ${target.rate} requests/s: ${reasons.join("; ")}.`;
}

function capacityLine(steps) {
  if (steps.length === 0) return "Capacity: no steps in this run.";
  const passing = steps.filter((s) => s.meets);
  if (passing.length === 0) {
    return `Capacity: below the lowest step (${rps(steps[0].rate)}).`;
  }
  const best = passing[passing.length - 1];
  return `Capacity: ${rps(best.rate)}, the highest step with p95 under ${target.p95Ms} ms and errors under ${percent(target.errorRate)}.`;
}

function whereLines(run) {
  const users = `${run.users.toLocaleString("en-US")} users`;
  if (run.baseUrl) {
    return [`Where: ${new URL(run.baseUrl).host}. Seed: ${users}.`];
  }
  return [
    `Where: GitHub runner (API and Postgres on one runner). Seed: ${users}.`,
    "A runner number is not the cloud number (Cloud Run plus Supabase): it is a baseline that shows regressions and the cost of each call.",
  ];
}

/** A call with no requests in this run has no p95 (k6 shows 0). */
function callP95(metrics, name) {
  const key = `http_req_duration{call:${name}}`;
  if (value(metrics, key, "count") === 0) return "no calls";
  return ms(value(metrics, key, "p(95)"));
}

/**
 * @param {{ metrics: Record<string, { values: Record<string, number> }> }} summary k6 handleSummary data
 * @param {{ users: number, baseUrl?: string, stepSeconds?: number }} run
 */
export function makeReport(summary, run) {
  const metrics = summary.metrics ?? {};
  const steps = readSteps(metrics, run.stepSeconds);
  const calls = Object.keys(metrics)
    .map((key) => key.match(/^http_req_duration\{call:([^}]+)\}$/)?.[1])
    .filter(Boolean)
    .sort();

  const lines = [
    "# Load test report",
    "",
    verdictLine(steps),
    `Target: p95 under ${target.p95Ms} ms and errors under ${percent(target.errorRate)} at ${target.rate} requests/s (scale-1000.md).`,
    capacityLine(steps),
    "",
    ...whereLines(run),
    "",
    "| Step | Sent | p95 | Errors | Meets target |",
    "| ---: | ---: | --: | -----: | ------------ |",
    ...steps.map(
      (s) =>
        `| ${rps(s.rate)} | ${rps(s.achieved)} | ${ms(s.p95)} | ${percent(s.errorRate)} | ${s.meets ? "yes" : "no"} |`,
    ),
    "",
    "| Call | p95 |",
    "| ---- | --: |",
    ...calls.map((name) => `| ${name} | ${callP95(metrics, name)} |`),
    "",
  ];
  return lines.join("\n");
}
