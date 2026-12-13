// Stop: before the agent says "done", run lint, boundaries, typecheck and tests
// on what changed. If something fails, the agent keeps working instead of stopping.
import { execSync } from "node:child_process";
import { readInput, sh } from "./lib.mjs";

const input = await readInput();
if (input.stop_hook_active) process.exit(0); // Already retried once. Let it stop.
if (process.env.GITHUB_ACTIONS === "true") process.exit(0); // CI runs the checks itself.

const changed = sh("git status --porcelain");
const ahead = sh("git rev-list --count origin/pre-develop..HEAD 2>/dev/null");
if (!changed && (!ahead || ahead === "0")) process.exit(0);

try {
  execSync("pnpm -s verify:changed", {
    cwd: input.cwd ?? process.cwd(),
    stdio: ["ignore", "pipe", "pipe"],
    encoding: "utf8",
    env: { ...process.env, TURBO_TELEMETRY_DISABLED: "1", TURBO_SCM_BASE: "origin/pre-develop" },
  });
} catch (error) {
  const output = `${error.stdout ?? ""}${error.stderr ?? ""}`.split("\n").slice(-60).join("\n");
  process.stdout.write(
    JSON.stringify({
      decision: "block",
      reason: `Checks failed. Fix them before you finish:\n${output}`,
    }),
  );
}
