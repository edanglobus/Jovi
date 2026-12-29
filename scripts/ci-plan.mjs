// Picks the checks a PR needs, so CI does not test what the change can't affect.
// Unsure means everything: a path no rule knows runs all checks.
// Spec: agent-os/specs/2026-12-28-0040-fewer-test-minutes.
// Input: env EVENT, BASE, DRAFT, and the changed files on stdin. Output: name=value lines.
import { appendFileSync } from "node:fs";
import { argv } from "node:process";
import { pathToFileURL } from "node:url";

/** Workspaces with tests. */
export const PACKAGES = ["tokens", "shared", "ui", "api", "web", "mobile"];
/** Jobs of ci.yml the plan turns on or off. */
export const JOBS = ["quality", "docker", "infra", "db", "exit-plan", "visual"];

const ALL = { packages: PACKAGES, jobs: JOBS };
const LIGHT = { packages: [], jobs: [] };

// First match wins. `packages` are those whose tests run: the changed one, those that import it, and
// those whose tests read its files.
const RULES = [
  // Tests read these docs.
  [/^infra\/README\.md$/, { jobs: ["quality", "exit-plan"] }],
  [/^agent-os\/specs\/2026-12-22-0200-ui-v4-spikes\//, { jobs: ["quality"] }],
  [/^design\/v4\/bax\//, { packages: ["shared"], jobs: ["quality"] }],
  [/^scripts\/.*\.md$/, { jobs: ["quality"] }],
  // Docs and pictures no test reads.
  [/^(agent-os|design)\//, LIGHT],
  [/^[^.].*\.md$/, LIGHT],

  // apps/web's privacy test names the company behind every adapter.
  [
    /^apps\/api\/src\/integrations\//,
    { packages: ["api", "shared", "web"], jobs: ["quality", "docker", "db"] },
  ],
  [/^apps\/api\//, { packages: ["api", "shared"], jobs: ["quality", "docker", "db"] }],
  // The API's image ships the built web, so web and ui changes build it too.
  // The API's emails use the web's pictures.
  [/^apps\/web\/public\//, { packages: ["web", "api"], jobs: ["quality", "docker"] }],
  // The phone's Insights tests compare its words and sums with the web's.
  [
    /^apps\/web\/src\/(i18n|features\/insights)\//,
    { packages: ["web", "mobile"], jobs: ["quality", "docker"] },
  ],
  [/^apps\/web\//, { packages: ["web"], jobs: ["quality", "docker"] }],
  [/^apps\/mobile\//, { packages: ["mobile", "ui", "shared"], jobs: ["quality"] }],
  [
    /^packages\/ui\//,
    { packages: ["ui", "web", "mobile", "shared"], jobs: ["quality", "docker", "visual"] },
  ],
  [
    /^packages\/(shared|tokens)\//,
    { packages: PACKAGES, jobs: ["quality", "docker", "db", "visual"] },
  ],

  [/^supabase\//, { packages: ["api"], jobs: ["quality", "db", "exit-plan"] }],
  // apps/web's privacy test reads how long backups are kept.
  [/^infra\//, { packages: ["api", "web"], jobs: ["quality", "infra"] }],
  [/^scripts\/db\//, { jobs: ["quality", "db", "exit-plan"] }],
  [/^scripts\/exit-plan/, { jobs: ["quality", "exit-plan"] }],
  [/^scripts\/(db-|deploy-smoke)/, { jobs: ["quality", "db"] }],
  [/^scripts\/web-bundle/, { packages: ["web"], jobs: ["quality"] }],
  // These decide what CI runs: try them on everything.
  [/^scripts\/(ci-|full-run)/, ALL],
  [/^scripts\//, { jobs: ["quality"] }],
];

/** What one changed file needs. */
export function planFile(file) {
  return RULES.find(([pattern]) => pattern.test(file))?.[1] ?? ALL;
}

/** The checks for this run: `{ packages, jobs }`, in a fixed order. */
export function plan({ event, base, draft, files }) {
  if (event === "pull_request" && draft) return LIGHT;
  if (event !== "pull_request" || base !== "pre-develop" || files.length === 0) return ALL;
  const needs = files.map(planFile);
  const pick = (all, key) => all.filter((name) => needs.some((need) => need[key]?.includes(name)));
  return { packages: pick(PACKAGES, "packages"), jobs: pick(JOBS, "jobs") };
}

/** Lines for $GITHUB_OUTPUT: one per job, and the packages as turbo filters. */
export function toOutput({ packages, jobs }) {
  return [
    ...JOBS.map((job) => `${job}=${jobs.includes(job)}`),
    `filters=${packages.map((name) => `--filter=@jovi/${name}`).join(" ")}`,
  ].join("\n");
}

if (argv[1] && import.meta.url === pathToFileURL(argv[1]).href) {
  let input = "";
  for await (const chunk of process.stdin) input += chunk;
  const output = toOutput(
    plan({
      event: process.env.EVENT,
      base: process.env.BASE,
      draft: process.env.DRAFT === "true",
      files: input.split("\n").filter(Boolean),
    }),
  );
  console.warn(output);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `${output}\n`);
}
