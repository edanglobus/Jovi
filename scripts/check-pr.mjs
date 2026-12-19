// CI gate for spec-driven and test-driven work (agent-os/decisions/0003).
// feat/fix PRs must link a spec folder and change at least one test file
// (.test.ts, .test.tsx, .test.mjs or supabase/tests).
// Input: env PR_TITLE, PR_BODY, and the list of changed files on stdin.
import { existsSync } from "node:fs";

const title = process.env.PR_TITLE ?? "";
const body = process.env.PR_BODY ?? "";
let changed = "";
for await (const chunk of process.stdin) changed += chunk;
const files = changed.split("\n").filter(Boolean);

const type = title.match(/^(\w+)(\(|!|:)/)?.[1] ?? "";
const needsGate = type === "feat" || type === "fix";
const errors = [];

if (needsGate) {
  const spec = body.match(/Spec:\s*`?(agent-os\/specs\/[\w.-]+)/)?.[1];
  if (!spec) {
    errors.push("Add a line `Spec: agent-os/specs/<folder>` to the PR body.");
  } else if (!existsSync(spec)) {
    errors.push(`Spec folder ${spec} does not exist in this branch.`);
  } else if (!existsSync(`${spec}/acceptance.md`)) {
    errors.push(`${spec}/acceptance.md is missing. Run the spec-first skill.`);
  }

  const touchesCode = files.some((f) => /^(apps|packages)\/[^/]+\/src\//.test(f));
  const touchesTests = files.some((f) => /\.test\.(tsx?|mjs)$|^supabase\/tests\//.test(f));
  const optOut = /No-tests:\s*\S+/.test(body);
  if (touchesCode && !touchesTests && !optOut) {
    errors.push(
      "Code changed but no test file did. TDD: add tests, or explain with `No-tests: <reason>`.",
    );
  }
}

if (errors.length > 0) {
  console.error(errors.map((e) => `- ${e}`).join("\n"));
  process.exit(1);
}
console.warn(needsGate ? "Spec and tests check passed." : `Type "${type}" skips the spec gate.`);
