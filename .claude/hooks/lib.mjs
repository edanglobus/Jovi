// Small helpers shared by the hook scripts. Hooks get JSON on stdin.
import { execSync } from "node:child_process";

export async function readInput() {
  let raw = "";
  for await (const chunk of process.stdin) raw += chunk;
  return raw ? JSON.parse(raw) : {};
}

/** Runs a shell command and returns trimmed stdout, or "" if it fails. */
export function sh(command) {
  try {
    return execSync(command, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return "";
  }
}

/** Blocks the tool call. The reason is shown to the agent so it can fix course. */
export function block(reason) {
  process.stderr.write(`${reason}\n`);
  process.exit(2);
}
