// PreToolUse(Bash): stops commands that break the repo rules. See docs/git-workflow.md.
import { block, readInput, sh } from "./lib.mjs";

const input = await readInput();
const cmd = input.tool_input?.command ?? "";
const branch = sh("git branch --show-current");

const rules = [
  [
    /git\s+push\b.*\b(main|master|develop)\b/,
    "Do not push to main or develop. Push your branch, open a PR.",
  ],
  [/git\s+push\b.*(--force(?!-with-lease)|\s-f\b)/, "Use --force-with-lease, never --force."],
  [/--no-verify\b/, "Do not skip git hooks. Fix the failing check instead."],
  [/git\s+reset\s+--hard\s+origin/, "Do not hard reset to a remote. Ask the person first."],
  [/\brm\s+-rf?\s+(\/|~|\.)(\s|$)/, "Refusing to delete the repo or home folder."],
  [/(cat|less|head|tail|more)\s+[^|]*\.env(\s|$)/, "Do not read .env. Use .env.example for names."],
  [/supabase\s+db\s+(reset|push)\b.*--linked/, "Never reset or push a linked (real) database."],
  [
    /supabase\s+db\s+push\b/,
    "Migrations reach real DBs only through CI. Use `supabase db reset` locally.",
  ],
  [
    /(^|[;&|(]\s*)terraform(\s+-chdir=\S+)?\s+(apply|destroy|import|taint|untaint|state\s+(rm|mv|push))\b/,
    "Real infra changes only through a PR and the Infra workflow. Use plan, fmt, validate locally.",
  ],
];

for (const [pattern, reason] of rules) {
  if (pattern.test(cmd)) block(`Blocked: ${reason}`);
}

if (/git\s+commit\b/.test(cmd) && ["main", "master", "develop"].includes(branch)) {
  block(`Blocked: you are on ${branch}. Branch from develop: git switch -c <type>/<short-name>`);
}
