// PostToolUse(Edit|Write|MultiEdit): formats and lints the file the agent just changed.
// Lint errors that can't be auto-fixed go back to the agent right away.
// Also nudges TDD: a source file with no test next to it gets a reminder.
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { block, readInput } from "./lib.mjs";

const input = await readInput();
const file = input.tool_input?.file_path ?? "";
if (!/\.(ts|tsx|js|mjs|cjs|json|jsonc|css)$/.test(file)) process.exit(0);

try {
  execFileSync("pnpm", ["exec", "biome", "check", "--write", "--no-errors-on-unmatched", file], {
    cwd: input.cwd ?? process.cwd(),
    stdio: ["ignore", "pipe", "pipe"],
    encoding: "utf8",
  });
} catch (error) {
  const output = `${error.stdout ?? ""}${error.stderr ?? ""}`.split("\n").slice(0, 40).join("\n");
  block(`Lint errors in ${file} (fix them now):\n${output}`);
}

const isSource = /\/(apps|packages)\/[^/]+\/src\/.+\.tsx?$/.test(file);
const skip =
  /(\.test\.tsx?|\.stories\.tsx?|\/index\.tsx?|\/port\.ts|\/ports\.ts|\/fake\.ts|\.d\.ts)$|\/src\/app\//.test(
    file,
  );
const testFile = file.replace(/\.(tsx?)$/, ".test.$1");
if (isSource && !skip && !existsSync(testFile)) {
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: "PostToolUse",
        additionalContext: `TDD: ${testFile.split("/").pop()} does not exist. Tests come first (tdd skill), unless this file is covered through its module door.`,
      },
    }),
  );
}
