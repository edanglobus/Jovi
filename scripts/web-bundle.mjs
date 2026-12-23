// CI gate for the owner web's first load (B484): the gzip size of the files `index.html` names, so a
// section that slips back into the first script is seen. A fixed budget: the build gives the same
// size on every machine.
// CLI: node scripts/web-bundle.mjs <web build folder>
import { appendFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { measureFirstLoad } from "./perf/bundle.mjs";

export const BUDGET_BYTES = 350_000;

const inBytes = (bytes) => `${bytes.toLocaleString("en-US")} bytes`;

function main([dist]) {
  if (!dist) {
    console.error("Usage: node scripts/web-bundle.mjs <web build folder>");
    return 2;
  }
  let bytes;
  try {
    bytes = measureFirstLoad(dist);
  } catch (error) {
    process.stdout.write(`::error::${error.message}\n`);
    return 1;
  }
  const isTooBig = bytes > BUDGET_BYTES;
  const report = `### Web first load (gzip)

| First load | Budget | Result |
| --- | --- | --- |
| ${inBytes(bytes)} | ${inBytes(BUDGET_BYTES)} | ${isTooBig ? "too big" : "ok"} |
`;
  process.stdout.write(`${report}\n`);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, report);
  if (isTooBig) {
    process.stdout.write(
      `::error::The web's first load is ${inBytes(bytes)} gzip, over the budget of ${inBytes(BUDGET_BYTES)}. Load the new code with its section (apps/web/AGENTS.md). If it is meant to be bigger, raise BUDGET_BYTES in scripts/web-bundle.mjs in this PR.\n`,
    );
  }
  return isTooBig ? 1 : 0;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2));
}
