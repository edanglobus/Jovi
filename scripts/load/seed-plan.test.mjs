import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { makeSeedPlan } from "./seed-plan.mjs";

// Same list as jobStatuses in @jovi/shared (TS, not importable from node --test).
const jobStatuses = ["new", "offered", "accepted", "on_the_way", "arrived", "done", "canceled"];
const now = new Date("2026-12-15T12:00:00Z");
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

function plan(over = {}) {
  return makeSeedPlan({ users: 1000, runId: "r42", randomSeed: 7, now, ...over });
}

/** Every id field in the plan, from every list. */
function allIds(p) {
  const lists = [p.businesses, p.users, p.memberships, p.customers, p.jobTypes, p.jobs];
  return lists.flatMap((list) => list.map((row) => row.id));
}

describe("seed plan", () => {
  it("given 1,000 users and a fixed random seed, has exactly 1,000 users in 150 to 300 businesses", () => {
    const p = plan();

    assert.equal(p.users.length, 1000);
    assert.ok(p.businesses.length >= 150 && p.businesses.length <= 300, `${p.businesses.length}`);
  });

  it("gives each business exactly 1 owner and 2 to 6 techs", () => {
    const p = plan();

    for (const business of p.businesses) {
      const members = p.memberships.filter((m) => m.businessId === business.id);
      const owners = members.filter((m) => m.role === "owner");
      const techs = members.filter((m) => m.role === "tech");
      assert.equal(owners.length, 1, business.name);
      assert.ok(techs.length >= 2 && techs.length <= 6, `${business.name}: ${techs.length}`);
      assert.equal(members.length, owners.length + techs.length);
    }
  });

  it("makes the same plan twice from the same users, run id and random seed", () => {
    const first = plan();

    const second = plan();

    assert.deepEqual(second, first);
  });

  it("makes different plans from two different random seeds", () => {
    const one = plan({ randomSeed: 1 });

    const two = plan({ randomSeed: 2 });

    assert.notDeepEqual(two, one);
  });

  it("names every business Load test <run id> #<n> and uses every id once as a new uuid", () => {
    const p = plan();

    p.businesses.forEach((business, i) => {
      assert.equal(business.name, `Load test r42 #${i + 1}`);
    });
    const ids = allIds(p);
    for (const id of ids) assert.match(id, uuid);
    assert.equal(new Set(ids).size, ids.length);
  });

  it("points memberships, customers and jobs at a business and user of the same plan only", () => {
    const p = plan();
    const businessIds = new Set(p.businesses.map((b) => b.id));
    const userIds = new Set(p.users.map((u) => u.id));
    const customerBusiness = new Map(p.customers.map((c) => [c.id, c.businessId]));
    const memberOf = new Set(p.memberships.map((m) => `${m.businessId}/${m.userId}`));

    for (const m of p.memberships) {
      assert.ok(businessIds.has(m.businessId));
      assert.ok(userIds.has(m.userId));
    }
    for (const c of p.customers) assert.ok(businessIds.has(c.businessId));
    for (const job of p.jobs) {
      assert.ok(businessIds.has(job.businessId));
      assert.equal(customerBusiness.get(job.customerId), job.businessId);
      assert.ok(memberOf.has(`${job.businessId}/${job.techId}`), job.id);
    }
  });

  it("gives each tech jobs this month and last month in every job status of jobStatuses", () => {
    const p = plan();
    const techs = p.memberships.filter((m) => m.role === "tech");

    for (const tech of techs) {
      const jobs = p.jobs.filter(
        (j) => j.techId === tech.userId && j.businessId === tech.businessId,
      );
      const months = new Set(jobs.map((j) => j.scheduledAt.slice(0, 7)));
      const statuses = new Set(jobs.map((j) => j.status));
      assert.ok(months.has("2026-12") && months.has("2026-11"), [...months].join(","));
      assert.deepEqual([...statuses].sort(), [...jobStatuses].sort());
    }
  });

  it("makes job amounts whole cents above zero and times UTC", () => {
    const p = plan();

    for (const job of p.jobs) {
      assert.ok(Number.isInteger(job.amountCents) && job.amountCents > 0, `${job.amountCents}`);
      for (const [key, value] of Object.entries(job)) {
        if (key.endsWith("At") && value !== null) {
          assert.match(value, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{3})?Z$/, key);
        }
      }
    }
  });

  it("refuses fewer than 3 users, more than 10,000 or a user count that is not a whole number, with the reason", () => {
    const counts = [0, 2, 2.5, Number.NaN, "1000", 10_001];

    for (const users of counts) {
      assert.throws(() => plan({ users }), /users/i, `users: ${users}`);
    }
  });

  it("never dates a job's created or accepted time after now", () => {
    const p = plan();

    for (const job of p.jobs) {
      assert.ok(Date.parse(job.createdAt) <= now.getTime(), `created ${job.createdAt}`);
      if (job.acceptedAt) assert.ok(Date.parse(job.acceptedAt) <= now.getTime(), job.acceptedAt);
    }
  });

  it("gives each run id its own block of user phones, so two runs on one database don't share a phone", () => {
    const a = plan({ runId: "r42" });
    const b = plan({ runId: "r43" });

    const blockOf = (p) => new Set(p.users.map((u) => u.phone.slice(0, 8)));
    assert.equal(blockOf(a).size, 1);
    assert.equal(blockOf(b).size, 1);
    assert.notDeepEqual(blockOf(a), blockOf(b));
    const phonesA = new Set(a.users.map((u) => u.phone));
    assert.equal(phonesA.size, a.users.length);
    assert.ok(b.users.every((u) => !phonesA.has(u.phone)));
  });
});
