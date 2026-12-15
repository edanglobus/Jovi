// Writes report.md from the k6 summary (spec B180).
// Usage: node scripts/load/write-report.mjs <k6-summary.json> <report.md>
// Env: LOAD_USERS (seed size), LOAD_BASE_URL (empty on the runner), LOAD_MODE or the workflow's MODE.
import { readFileSync, writeFileSync } from "node:fs";
import { makeReport } from "./report.mjs";

const [summaryFile, reportFile] = process.argv.slice(2);
if (!summaryFile || !reportFile) {
  console.error("Usage: node scripts/load/write-report.mjs <k6-summary.json> <report.md>");
  process.exit(2);
}
const env = process.env;
const summary = JSON.parse(readFileSync(summaryFile, "utf8"));
const report = makeReport(summary, {
  users: Number(env.LOAD_USERS ?? "0"),
  ...(env.LOAD_BASE_URL ? { baseUrl: env.LOAD_BASE_URL } : {}),
  // Same step length as load.k6.js; the smoke run is one 20 s step.
  stepSeconds: (env.LOAD_MODE || env.MODE) === "full" ? 60 : 20,
});
writeFileSync(reportFile, report);
process.stdout.write(report);
