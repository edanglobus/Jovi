// SessionStart: gives the agent the git picture and the newest learnings up front.
import { readFileSync } from "node:fs";
import { sh } from "./lib.mjs";

const branch = sh("git branch --show-current");
const lines = [
  `Branch: ${branch || "(detached)"}`,
  ["main", "develop"].includes(branch)
    ? `You are on ${branch}. Create a branch from pre-develop before you change anything.`
    : "",
  `Changed files:\n${sh("git status --short") || "(none)"}`,
  `Recent commits:\n${sh("git log --oneline -5")}`,
];

try {
  const learnings = readFileSync("agent-os/learnings.md", "utf8").split("\n");
  const start = learnings.findIndex((line) => line.startsWith("## Log"));
  if (start >= 0)
    lines.push(`Newest learnings:\n${learnings.slice(start + 1, start + 12).join("\n")}`);
} catch {
  // No learnings file yet.
}

process.stdout.write(lines.filter(Boolean).join("\n\n"));
