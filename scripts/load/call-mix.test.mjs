import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { buildRequest, callMix, pickCall, seededRandom } from "./call-mix.mjs";
import { makeSeedPlan } from "./seed-plan.mjs";

const now = new Date("2026-12-15T12:00:00Z");
const uuids = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g;

const key = (call) => `${call.method.toUpperCase()} ${call.path}`;

/** Method and path pairs from openapi.yaml, read by indent (no yaml package in scripts). */
function openapiRoutes() {
  const text = readFileSync(new URL("../../apps/api/openapi.yaml", import.meta.url), "utf8");
  const routes = new Set();
  let path = null;
  for (const line of text.split("\n")) {
    const pathLine = line.match(/^ {2}(\/\S+):\s*$/);
    if (pathLine) path = pathLine[1];
    const methodLine = line.match(/^ {4}(get|post|put|patch|delete):\s*$/);
    if (path && methodLine) routes.add(`${methodLine[1].toUpperCase()} ${path}`);
  }
  return routes;
}

function shares(role) {
  const random = seededRandom(42);
  const counts = new Map();
  for (let i = 0; i < 10_000; i++) {
    const call = pickCall(role, random);
    counts.set(key(call), (counts.get(key(call)) ?? 0) + 1);
  }
  return counts;
}

function expectWeights(role) {
  const counts = shares(role);
  const total = callMix[role].reduce((sum, call) => sum + call.weight, 0);
  const allowed = new Set(callMix[role].map(key));

  for (const name of counts.keys()) assert.ok(allowed.has(name), `${role} got ${name}`);
  for (const call of callMix[role]) {
    const got = ((counts.get(key(call)) ?? 0) / 10_000) * 100;
    const want = (call.weight / total) * 100;
    assert.ok(Math.abs(got - want) <= 2, `${key(call)}: ${got} vs ${want}`);
  }
}

function plan() {
  return makeSeedPlan({ users: 60, runId: "r42", randomSeed: 7, now });
}

function member(p, role, index = 0) {
  return p.memberships.filter((m) => m.role === role)[index];
}

/** Every id that belongs to one business: itself, its people, customers, job types and jobs. */
function idsOf(p, businessId) {
  const ids = new Set([businessId]);
  for (const m of p.memberships.filter((r) => r.businessId === businessId)) ids.add(m.userId);
  for (const list of [p.customers, p.jobTypes, p.jobs, p.memberships]) {
    for (const row of list.filter((r) => r.businessId === businessId)) ids.add(row.id);
  }
  return ids;
}

describe("call mix", () => {
  it("picks only tech calls for a tech over 10,000 calls with a fixed seed, each within 2 points of its weight", () => {
    expectWeights("tech");
  });

  it("picks only owner calls for an owner over 10,000 calls with a fixed seed, each within 2 points of its weight", () => {
    expectWeights("owner");
  });

  it("checks every call against apps/api/openapi.yaml: each method and path is a route there", () => {
    const routes = openapiRoutes();

    const calls = [...callMix.tech, ...callMix.owner];

    assert.ok(calls.length >= 16);
    for (const call of calls)
      assert.ok(routes.has(key(call)), `${key(call)} is not in openapi.yaml`);
  });

  it("keeps writes at most 10% of calls when weights are summed per role", () => {
    const isWrite = (call) => call.method.toUpperCase() !== "GET" && !call.path.endsWith("/search");

    for (const role of ["tech", "owner"]) {
      const total = callMix[role].reduce((sum, call) => sum + call.weight, 0);
      const writes = callMix[role].filter(isWrite).reduce((sum, call) => sum + call.weight, 0);
      assert.ok(writes / total <= 0.1, `${role}: ${writes}/${total}`);
    }
  });

  it("builds a call with a job id for a tech from one of that tech's seeded jobs", () => {
    const p = plan();
    const tech = member(p, "tech");
    const call = callMix.tech.find((c) => c.path.includes("{jobId}"));
    const random = seededRandom(3);

    const requests = Array.from({ length: 50 }, () =>
      buildRequest(call, { userId: tech.userId, businessId: tech.businessId, plan: p }, random),
    );

    const own = new Set(p.jobs.filter((j) => j.techId === tech.userId).map((j) => j.id));
    for (const request of requests) {
      assert.doesNotMatch(request.path, /\{jobId\}/);
      const [jobId] = request.path.match(uuids);
      assert.ok(own.has(jobId), request.path);
    }
  });

  it("builds a new job call for an owner with the owner's business and one of its seeded customers and job types", () => {
    const p = plan();
    const owner = member(p, "owner");
    const call = callMix.owner.find(
      (c) => c.method.toUpperCase() === "POST" && c.path === "/v1/jobs",
    );

    const request = buildRequest(
      call,
      { userId: owner.userId, businessId: owner.businessId, plan: p },
      seededRandom(3),
    );

    const phones = p.customers.filter((c) => c.businessId === owner.businessId).map((c) => c.phone);
    const types = p.jobTypes.filter((t) => t.businessId === owner.businessId).map((t) => t.id);
    assert.equal(request.body.businessId, owner.businessId);
    assert.ok(phones.includes(request.body.phone), request.body.phone);
    assert.ok(types.includes(request.body.jobTypeId), request.body.jobTypeId);
  });

  it("puts no id of business B in any call built for a tech of business A", () => {
    const p = plan();
    const tech = member(p, "tech");
    const otherIds = new Set(
      p.businesses.filter((b) => b.id !== tech.businessId).flatMap((b) => [...idsOf(p, b.id)]),
    );
    const random = seededRandom(5);

    const requests = callMix.tech.flatMap((call) =>
      Array.from({ length: 20 }, () =>
        buildRequest(call, { userId: tech.userId, businessId: tech.businessId, plan: p }, random),
      ),
    );

    for (const request of requests) {
      for (const id of JSON.stringify(request).match(uuids) ?? []) {
        assert.ok(!otherIds.has(id), `${request.method} ${request.path} carries ${id}`);
      }
    }
  });
});
