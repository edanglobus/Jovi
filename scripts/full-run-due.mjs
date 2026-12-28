// After a merge into pre-develop: is it time for the daily run of every check?
// Spec: agent-os/specs/2026-12-28-0040-fewer-test-minutes.
// Input: GitHub's list of CI runs started by hand on pre-develop, as JSON on stdin.
import { argv } from "node:process";
import { pathToFileURL } from "node:url";

// Under a day, so the run does not slip an hour later every day.
const HOURS = 20;

/** `runs` newest first, as GitHub lists them. */
export function isDue(runs, now) {
  if (runs.some((run) => run.status !== "completed")) return false;
  const [last] = runs;
  return last?.conclusion !== "success" || now - Date.parse(last.created_at) >= HOURS * 3_600_000;
}

if (argv[1] && import.meta.url === pathToFileURL(argv[1]).href) {
  let input = "";
  for await (const chunk of process.stdin) input += chunk;
  process.stdout.write(`due=${isDue(JSON.parse(input).workflow_runs, Date.now())}\n`);
}
