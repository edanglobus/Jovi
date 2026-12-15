import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { makeSeedPlan } from "./seed-plan.mjs";
import { closeMoney, planToSql } from "./seed-sql.mjs";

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

  it("rounds the tech share toward zero like the API's split, so the leftover cent goes to the business", () => {
    const job = { amountCents: 10_150, paymentMethod: "card" };

    const money = closeMoney(job, 45);

    // 10,150 x 45% = 4,567.5 cents.
    assert.equal(money.techShare, 4567);
    assert.equal(money.businessShare, 5583);
    assert.equal(money.balanceChange, 4567);
  });
});
