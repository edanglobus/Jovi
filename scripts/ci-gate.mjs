// The last check of ci.yml. GitHub counts a skipped job as passed, so this one compares what ran
// with the plan: a planned job must pass, any other must be skipped.
// Spec: agent-os/specs/2026-12-28-0040-fewer-test-minutes. Input: env NEEDS = toJSON(needs).
import { argv } from "node:process";
import { pathToFileURL } from "node:url";

/** The job that runs the light checks and makes the plan. */
const PLANNER = "spec-and-tests";

/** Problems, one line each. Empty: all good. */
export function problems(needs) {
  const { [PLANNER]: planner, ...jobs } = needs;
  if (planner?.result !== "success") return [`${PLANNER}: ${planner?.result ?? "missing"}`];
  return Object.entries(jobs).flatMap(([name, { result }]) => {
    const planned = planner.outputs?.[name];
    if (planned !== "true" && planned !== "false") return [`${name}: not in the plan`];
    const wanted = planned === "true" ? "success" : "skipped";
    return result === wanted ? [] : [`${name}: ${result}, expected ${wanted}`];
  });
}

if (argv[1] && import.meta.url === pathToFileURL(argv[1]).href) {
  const found = problems(JSON.parse(process.env.NEEDS ?? "{}"));
  for (const line of found) console.error(`::error::${line}`);
  if (found.length > 0) process.exit(1);
  console.warn("Every planned check passed.");
}
