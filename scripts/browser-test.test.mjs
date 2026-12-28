// Spec: agent-os/specs/2026-12-22-1800-promotion-browser-test (acceptance "Workflow").
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

describe("browser-test workflow", () => {
  const workflow = readFileSync(
    new URL("../.github/workflows/browser-test.yml", import.meta.url),
    "utf8",
  );

  it("Given a PR into develop, when CI runs, then the browser test runs; on other PRs only with the label browser-test", () => {
    assert.match(
      workflow,
      /^on:\n {2}pull_request:\n {4}#[^\n]*\n {4}types: \[opened, synchronize, reopened, ready_for_review, labeled, edited\]/m,
    );
    assert.match(
      workflow,
      /\(github\.base_ref == 'develop' && !github\.event\.pull_request\.draft\) \|\|\s+contains\(github\.event\.pull_request\.labels\.\*\.name, 'browser-test'\)/,
    );
    assert.match(workflow, /run: pnpm e2e:web/);
  });

  it("Given browser-test.yml, when it is read, then it uses no secret and keeps the screenshot and log only of a failed run", () => {
    assert.doesNotMatch(workflow, /secrets\./);
    assert.doesNotMatch(workflow, /pull_request_target|environment:/);
    assert.match(workflow, /if: failure\(\)\n\s+uses: actions\/upload-artifact/);
  });
});
