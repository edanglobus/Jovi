// PreToolUse(Bash): stops commands that break the repo rules.
// See agent-os/standards/git/branches-and-commits.md and git/hooks.md.
import { block, readInput, sh } from "./lib.mjs";

const input = await readInput();
const cmd = input.tool_input?.command ?? "";
// Quoted text (commit messages, echo) must not trip flag rules.
const bare = cmd.replace(/"(?:[^"\\]|\\.)*"|'[^']*'/g, '""');
const branch = sh("git branch --show-current");
const PROTECTED = ["main", "master", "develop", "pre-develop"];

const rules = [
  [
    bare,
    /git\s+push\b.*(\s|:|\+)(refs\/heads\/)?(main|master|develop|pre-develop)(\s|$)/,
    "Do not push to main, develop or pre-develop. Push your branch, open a PR.",
  ],
  [
    bare,
    /git\s+push\b.*(--force(?!-with-lease)|\s-f\b|\s\+\S)/,
    "Use --force-with-lease, never --force.",
  ],
  [
    bare,
    /git\s+(commit|push|merge|rebase)\b[^;&|]*\s--no-verify\b/,
    "Do not skip git hooks. Fix the failing check instead.",
  ],
  [bare, /git\s+reset\s+--hard\s+origin/, "Do not hard reset to a remote. Ask the person first."],
  [
    bare,
    /\brm\s+-[a-zA-Z]*r[a-zA-Z]*\s+(\/|~|\.|\.\/|\*)(\s|$)/,
    "Refusing to delete the repo or home folder.",
  ],
  [
    cmd,
    /\b(cat|less|head|tail|more|grep|rg|source|cp|mv|bat|sed|awk|strings|xxd|base64)\b[^|;&]*\.env(\.(?!example\b)[\w-]+)?(\s|$|["'])/,
    "Do not read .env. Use .env.example for names.",
  ],
  [
    bare,
    /supabase\s+db\s+(reset|push)\b.*--linked/,
    "Never reset or push a linked (real) database.",
  ],
  [
    bare,
    /supabase\s+db\s+push\b/,
    "Real databases get migrations from CI only. Use `supabase db reset` locally.",
  ],
  [
    bare,
    /(^|[;&|(]\s*)terraform(\s+-chdir=\S+)?\s+(apply|destroy|import|taint|untaint|state\s+(rm|mv|push))\b/,
    "Real infra changes only through a PR and the Infra workflow. Use plan, fmt, validate locally.",
  ],
];

for (const [text, pattern, reason] of rules) {
  if (pattern.test(text)) block(`Blocked: ${reason}`);
}

if (/git\s+(commit|push)\b/.test(bare) && PROTECTED.includes(branch)) {
  block(
    `Blocked: you are on ${branch}. Branch from pre-develop: git switch -c <type>/<short-name>`,
  );
}
