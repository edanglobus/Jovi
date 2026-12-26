// The boundary rules catch what they say. Plants made-up files in a throwaway folder and runs the
// repo's real rules there. Spec: agent-os/specs/2026-12-26-2030-integration-safety
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const REPO = fileURLToPath(new URL("..", import.meta.url));
const DEPCRUISE = join(REPO, "node_modules/dependency-cruiser/bin/dependency-cruiser.mjs");

const inside = "export const inside = 1;\n";
const FILES = {
  // One of everything, reached the right way: through its door.
  "apps/web/src/features/money/index.ts": 'export { inside } from "./settle";\n',
  "apps/web/src/features/money/settle.ts": inside,
  "apps/mobile/src/features/money/index.ts": 'export { inside } from "./settle";\n',
  "apps/mobile/src/features/money/settle.ts": inside,
  "apps/api/src/modules/jobs/index.ts": inside,
  "apps/api/src/integrations/email/index.ts": 'export { inside } from "./resend";\n',
  "apps/api/src/integrations/email/resend.ts": inside,
  "apps/web/src/routes/good.ts": 'export { inside } from "../features/money";\n',
  "apps/web/src/start.ts": 'export { inside } from "./features/money";\n',
  "apps/mobile/src/app/good.ts": 'export { inside } from "../features/money";\n',
  "apps/api/src/integrations/sms/index.ts": 'export { inside } from "../email";\n',
  "apps/api/src/app.ts": 'export { inside } from "./integrations/sms";\n',
};

/** Names of the broken rules, after adding `extra` to the good files. */
function brokenRules(extra) {
  const root = mkdtempSync(join(tmpdir(), "jovi-boundaries-"));
  try {
    copyFileSync(join(REPO, "tsconfig.base.json"), join(root, "tsconfig.base.json"));
    for (const [file, code] of Object.entries({ ...FILES, ...extra })) {
      mkdirSync(dirname(join(root, file)), { recursive: true });
      writeFileSync(join(root, file), code);
    }
    const config = join(REPO, ".dependency-cruiser.cjs");
    const run = spawnSync(
      process.execPath,
      [DEPCRUISE, "apps", "--config", config, "--output-type", "json"],
      { cwd: root, encoding: "utf8", maxBuffer: 1024 * 1024 * 50 },
    );
    const { summary } = JSON.parse(run.stdout);
    // A run that read nothing must not look like "nothing broken".
    assert.equal(summary.totalCruised, Object.keys({ ...FILES, ...extra }).length);
    return summary.violations.map((one) => one.rule.name);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

test("Given imports through index.ts, when boundaries run, then they pass", () => {
  assert.deepEqual(brokenRules({}), []);
});

const wrong = [
  ["a web route", "apps/web/src/routes/bad.ts", "../features/money/settle"],
  ["a web root file", "apps/web/src/bad.ts", "./features/money/settle"],
  ["a phone route", "apps/mobile/src/app/bad.ts", "../features/money/settle"],
];
for (const [who, file, path] of wrong) {
  test(`Given ${who} that imports a file inside a feature, when boundaries run, then it fails`, () => {
    const rules = brokenRules({ [file]: `export { inside } from "${path}";\n` });

    assert.deepEqual(rules, ["app-feature-only-through-index"]);
  });
}

test("Given an integration that imports a file inside another integration, when boundaries run, then it fails", () => {
  const rules = brokenRules({
    "apps/api/src/integrations/sms/bad.ts": 'export { inside } from "../email/resend";\n',
  });

  assert.deepEqual(rules, ["api-integration-only-through-index-of-another"]);
});

test("Given an integration that imports a module, when boundaries run, then it fails", () => {
  const rules = brokenRules({
    "apps/api/src/integrations/sms/bad.ts": 'export { inside } from "../../modules/jobs";\n',
  });

  assert.deepEqual(rules, ["api-integration-knows-no-module"]);
});

test("Given a platform file that imports an integration, when boundaries run, then it fails", () => {
  const rules = brokenRules({
    "apps/api/src/platform/bad.ts": 'export { inside } from "../integrations/email";\n',
  });

  assert.deepEqual(rules, ["api-platform-knows-no-vendor"]);
});
