// The performance gate of the UI move (B337, run again by B355): a new run against baseline.json.
// Web JS gzip, CSS gzip, LCP median and phone cold start may be at most 10% worse; job list fps
// must round to 60. A phone value not measured makes the verdict incomplete, never pass.
// CLI: pnpm perf:compare <run.json> [--baseline <file>]; exits non-zero unless the verdict is pass.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const lowerIsBetter = [
  ["web.jsGzipBytes", (m) => m.web?.jsGzipBytes],
  ["web.cssGzipBytes", (m) => m.web?.cssGzipBytes],
  ["web.lcpMs.median", (m) => m.web?.lcpMs?.median],
  ["phone.coldStartMs", (m) => m.phone?.coldStartMs?.value],
];
const fpsOf = (m) => m.phone?.jobListFps?.value;
const measured = (value) => Number.isFinite(value);

/** Change from before to after in %, one decimal; null when it can't be worked out. */
const changePercent = (before, after) =>
  measured(before) && measured(after) && before !== 0
    ? Math.round(((after - before) / before) * 1000) / 10
    : null;

/**
 * @returns {{ verdict: "pass" | "fail" | "incomplete",
 *   metrics: Array<{ name: string, baseline: number | null, value: number | null,
 *   changePercent: number | null, status: "pass" | "fail" | "not measured" }> }}
 */
export function compare(baseline, run) {
  const metrics = lowerIsBetter.map(([name, read]) => {
    const before = read(baseline) ?? null;
    const after = read(run) ?? null;
    const status =
      !measured(before) || !measured(after)
        ? "not measured"
        : // Integers only: 10% worse exactly passes, no float rounding at the edge
          after * 10 <= before * 11
          ? "pass"
          : "fail";
    return {
      name,
      baseline: before,
      value: after,
      changePercent: changePercent(before, after),
      status,
    };
  });
  const fpsBefore = fpsOf(baseline) ?? null;
  const fps = fpsOf(run) ?? null;
  metrics.push({
    name: "phone.jobListFps",
    baseline: fpsBefore,
    value: fps,
    changePercent: changePercent(fpsBefore, fps),
    status:
      !measured(fpsBefore) || !measured(fps)
        ? "not measured"
        : Math.round(fps) >= 60
          ? "pass"
          : "fail",
  });
  const verdict = metrics.some((m) => m.status === "fail")
    ? "fail"
    : metrics.some((m) => m.status === "not measured")
      ? "incomplete"
      : "pass";
  return { verdict, metrics };
}

/** One line per metric: name, baseline, new value, change in %, status. */
export function formatResult(result) {
  const show = (value) => (value === null ? "-" : String(value));
  const lines = result.metrics.map((m) => {
    const change =
      m.changePercent === null
        ? "-"
        : `${m.changePercent > 0 ? "+" : ""}${m.changePercent.toFixed(1)}%`;
    return `${m.name.padEnd(18)} baseline ${show(m.baseline).padStart(8)}  new ${show(m.value).padStart(8)}  change ${change.padStart(7)}  ${m.status}`;
  });
  return [...lines, `verdict: ${result.verdict}`].join("\n");
}

function main(args) {
  const at = args.indexOf("--baseline");
  const baselineFile =
    at === -1 ? fileURLToPath(new URL("./baseline.json", import.meta.url)) : args[at + 1];
  const runFile = args.find(
    (arg, index) => !arg.startsWith("--") && (at === -1 || index !== at + 1),
  );
  if (!runFile || !baselineFile) {
    console.error("Usage: pnpm perf:compare <run.json> [--baseline <file>]");
    return 2;
  }
  const read = (file) => JSON.parse(readFileSync(file, "utf8"));
  const result = compare(read(baselineFile), read(runFile));
  process.stdout.write(`${formatResult(result)}\n`);
  return result.verdict === "pass" ? 0 : 1;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2));
}
