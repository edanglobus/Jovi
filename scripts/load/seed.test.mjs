import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { claimsOutsidePlan, stopReason } from "./seed.mjs";
import { makeSeedPlan } from "./seed-plan.mjs";

const plan = makeSeedPlan({
  users: 20,
  runId: "r42",
  randomSeed: 7,
  now: new Date("2026-12-15T12:00:00Z"),
});
const [first, second] = plan.businesses;
const otherBusiness = "00000000-0000-4000-8000-000000000001";

describe("seed", () => {
  it("reports a seeded user whose businesses claim names a business outside this run's plan", () => {
    const claims = {
      [plan.users[0].id]: { businesses: { [first.id]: {}, [otherBusiness]: {} } },
    };

    const outside = claimsOutsidePlan(plan, claims);

    assert.deepEqual(outside, [`${plan.users[0].id} -> ${otherBusiness}`]);
  });

  it("passes seeded users whose businesses claims name only businesses of this run's plan", () => {
    const claims = {
      [plan.users[0].id]: { businesses: { [first.id]: {} } },
      [plan.users[1].id]: { businesses: { [first.id]: {}, [second.id]: {} } },
      [plan.users[2].id]: {},
    };

    const outside = claimsOutsidePlan(plan, claims);

    assert.deepEqual(outside, []);
  });

  it("says only the first line of psql's error, so a statement with seed data is not printed", () => {
    const result = {
      status: 3,
      stderr:
        "psql:<stdin>:12: ERROR:  duplicate key value\nDETAIL:  Key (phone)=(+15551234567)\nLINE 2: insert ...\n",
    };

    assert.equal(stopReason(result), "psql:<stdin>:12: ERROR:  duplicate key value");
  });
});
