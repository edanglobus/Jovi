// Branch names: <type>/<short-name> in kebab-case, e.g. feat/close-job.
// Used by lefthook (pre-commit, pre-push) and CI. See agent-os/standards/git/branches-and-commits.md.
import { execSync } from "node:child_process";

const TYPES = [
  "feat",
  "fix",
  "hotfix",
  "release",
  "refactor",
  "test",
  "docs",
  "chore",
  "ci",
  "build",
  "perf",
];
const PATTERN = new RegExp(`^(${TYPES.join("|")})/[a-z0-9]+(-[a-z0-9]+)*$`);
// claude/ branches come from the Claude GitHub App and Claude Code web sessions.
const ALLOWED = [
  /^main$/,
  /^develop$/,
  /^pre-develop$/,
  /^dependabot\//,
  /^release-please--/,
  /^claude\//,
];

export function checkBranch(name) {
  if (ALLOWED.some((rule) => rule.test(name))) return null;
  if (PATTERN.test(name) && name.length <= 50) return null;
  return `Branch "${name}" breaks the naming rule. Use <type>/<short-name>, kebab-case, max 50 chars.\nTypes: ${TYPES.join(", ")}. Example: feat/close-job`;
}

const isMain = import.meta.url === `file://${process.argv[1]}`;
if (isMain) {
  const name =
    process.argv[2] ?? execSync("git branch --show-current", { encoding: "utf8" }).trim();
  const error = name ? checkBranch(name) : null;
  if (error) {
    console.error(error);
    process.exit(1);
  }
}
