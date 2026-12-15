import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { makeSeedPlan } from "./seed-plan.mjs";
import { planToSql } from "./seed-sql.mjs";

const now = new Date("2026-12-15T12:00:00Z");

function smallPlan() {
  return makeSeedPlan({ users: 20, runId: "r42", randomSeed: 7, now });
}

describe("seed sql", () => {
  it("writes a plan as one transaction (begin, commit)", () => {
    const sql = planToSql(smallPlan());

    const text = sql.trim().toLowerCase();
    assert.match(text, /^begin;/);
    assert.match(text, /commit;$/);
    assert.equal(text.match(/\bbegin\b/g).length, 1);
    assert.equal(text.match(/\bcommit\b/g).length, 1);
  });

  it("writes a plan as SQL with no update, delete, truncate or drop", () => {
    const sql = planToSql(smallPlan());

    assert.doesNotMatch(sql, /\b(update|delete|truncate|drop)\b/i);
  });

  it("quotes a customer name with a quote in it safely", () => {
    const plan = smallPlan();
    plan.customers[0].name = "O'Brien'); drop table x; --";

    const sql = planToSql(plan);

    assert.ok(sql.includes("'O''Brien''); drop table x; --'"));
    assert.ok(!sql.includes("'O'Brien'"));
  });
});
