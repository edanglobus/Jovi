// Spec: agent-os/specs/2026-12-28-0040-fewer-test-minutes (acceptance "The daily run").
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isDue } from "./full-run-due.mjs";

const now = Date.parse("2026-12-28T12:00:00Z");
const run = (hoursAgo, conclusion, status = "completed") => ({
  status,
  conclusion,
  created_at: new Date(now - hoursAgo * 3_600_000).toISOString(),
});

describe("isDue", () => {
  it("Given no full run passed in the last 20 hours, when a PR is merged, then a full run starts", () => {
    assert.equal(isDue([], now), true);
    assert.equal(isDue([run(20, "success")], now), true);
  });

  it("Given a full run passed in the last 20 hours or is still going, when a PR is merged, then none starts", () => {
    assert.equal(isDue([run(19.9, "success")], now), false);
    assert.equal(isDue([run(0.1, null, "in_progress")], now), false);
    assert.equal(isDue([run(0.1, null, "queued")], now), false);
  });

  it("Given the last full run failed, when a PR is merged, then a new one starts", () => {
    assert.equal(isDue([run(1, "failure"), run(5, "success")], now), true);
    assert.equal(isDue([run(1, "cancelled")], now), true);
  });
});
