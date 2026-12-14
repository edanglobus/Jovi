// Spec: agent-os/specs/2026-12-14-2030-db-api-tests (acceptance "Routes against the real database").
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startTestDb, type TestDb } from "../../../../platform/testing";

let db: TestDb;

beforeAll(async () => {
  db = await startTestDb();
});

afterAll(async () => {
  await db?.stop();
});

/** A signed-up person in no business creates one through the API. */
async function createBusinessAs(phone: string) {
  const userId = await db.signUp(phone);
  const token = await db.tokenFor(userId);
  const businessId = randomUUID();
  const response = await db.app().request("/v1/businesses", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${token.bearer}` },
    body: JSON.stringify({
      id: businessId,
      name: "Lone Star Locks",
      timeZone: "America/Chicago",
      tradePack: "locksmith",
    }),
  });
  return { userId, businessId, response };
}

describe("POST /v1/businesses against the real database", () => {
  it("given a signed-up person in no business, when they create a business through the API, then they get 201, and the database holds the business, their owner membership and the trade pack job types", async () => {
    const { userId, businessId, response } = await createBusinessAs("+15125550201");

    const answer = (await response.json()) as { jobTypes: unknown[] };
    const businesses =
      await db.admin`select name from identity.businesses where id = ${businessId}`;
    const memberships = await db.admin`
      select r.key from identity.memberships m
        join identity.roles r on r.business_id = m.business_id and r.id = m.role_id
       where m.business_id = ${businessId} and m.user_id = ${userId} and m.active`;
    const jobTypes = await db.admin`
      select trade_pack from jobs.job_types where business_id = ${businessId}`;

    expect(response.status).toBe(201);
    expect(businesses).toEqual([{ name: "Lone Star Locks" }]);
    expect(memberships).toEqual([{ key: "owner" }]);
    expect(jobTypes.length).toBeGreaterThan(0);
    expect(jobTypes.length).toBe(answer.jobTypes.length);
    expect(new Set(jobTypes.map((t) => t.trade_pack))).toEqual(new Set(["locksmith"]));
  });

  it("given that create, when the audit log is read, then its row names the person (auth.uid() came through asCaller)", async () => {
    const { userId, businessId, response } = await createBusinessAs("+15125550202");

    const rows = await db.admin`
      select actor_user_id from audit.log
       where business_id = ${businessId} and table_name = 'identity.businesses'`;

    expect(response.status).toBe(201);
    expect(rows).toEqual([{ actor_user_id: userId }]);
  });

  it("given the person's token taken after the create, when it is read, then it lists the business with the owner's actions", async () => {
    const { userId, businessId, response } = await createBusinessAs("+15125550203");
    const ownerActions = (await db.admin`select key from identity.permissions order by key`).map(
      (r) => r.key as string,
    );

    const token = await db.tokenFor(userId);

    expect(response.status).toBe(201);
    expect(Object.keys(token.caller.businesses)).toEqual([businessId]);
    expect([...(token.caller.businesses[businessId] ?? [])].sort()).toEqual(ownerActions);
  });
});
