// Spec: agent-os/specs/2026-12-15-1030-job-queue (acceptance "Enqueue in the caller's transaction").
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { enqueue } from "./queue";
import { startTestDb, type TestDb } from "./testing";

let testDb: TestDb;
let ownerId: string;
let businessId: string;

beforeAll(async () => {
  testDb = await startTestDb();
  ownerId = await testDb.signUp("+15125558172");
  const { bearer } = await testDb.tokenFor(ownerId);
  businessId = randomUUID();
  const created = await testDb.app().request("/v1/businesses", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${bearer}` },
    body: JSON.stringify({
      id: businessId,
      name: "Lone Star Locks",
      timeZone: "America/Chicago",
      tradePack: "locksmith",
    }),
  });
  expect(created.status).toBe(201);
}, 60_000);

afterAll(async () => {
  await testDb?.stop();
});

/** Queue rows and the owner's goal for the business, read as superuser. */
async function saved() {
  const queue = await testDb.admin<{ kind: string }[]>`
    select kind from platform.queue where business_id = ${businessId}`;
  const goals = await testDb.admin<{ goal_cents: string }[]>`
    select goal_cents::text from analytics.monthly_goals
     where business_id = ${businessId} and user_id = ${ownerId}`;
  return { kinds: queue.map((r) => r.kind), goals: goals.map((r) => Number(r.goal_cents)) };
}

// Each test reads the rows before and compares, so it passes alone or after the other.
describe("enqueue in the caller's transaction", () => {
  it("given an owner's change and an enqueue in one `asCaller` call, when the call commits, then the queue row is saved", async () => {
    const db = testDb.openDb(1);
    const before = await saved();

    await db.asCaller(ownerId, async (query) => {
      await query("select analytics.set_monthly_goal($1, $2)", [businessId, 450_000]);
      await enqueue(query, {
        businessId,
        kind: "exports.build",
        payload: { exportId: randomUUID() },
      });
    });

    expect(await saved()).toEqual({ kinds: [...before.kinds, "exports.build"], goals: [450_000] });
  });

  it("given an owner's change and an enqueue in one `asCaller` call, when the call throws after the enqueue, then no queue row is saved", async () => {
    const db = testDb.openDb(1);
    const before = await saved();

    const call = db.asCaller(ownerId, async (query) => {
      await query("select analytics.set_monthly_goal($1, $2)", [businessId, 999_900]);
      await enqueue(query, {
        businessId,
        kind: "exports.build",
        payload: { exportId: randomUUID() },
      });
      throw new Error("later step failed");
    });

    await expect(call).rejects.toThrow("later step failed");
    expect(await saved()).toEqual(before);
  });
});
