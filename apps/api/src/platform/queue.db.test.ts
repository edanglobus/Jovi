// Spec: agent-os/specs/2026-12-15-1030-job-queue (acceptance "Enqueue in the caller's transaction")
// agent-os/specs/2026-12-15-1735-queue-hardening and agent-os/specs/2026-12-15-2110-queue-kinds-table.
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";
import { defineQueueKind, enqueue } from "./queue";
import { startTestDb, type TestDb } from "./testing";

const exportsBuild = defineQueueKind("exports.build", {
  schema: z.object({ exportId: z.string().uuid() }),
});
// Defined in code, but no migration adds its `platform.queue_kinds` row.
const unlisted = defineQueueKind("tests.unlisted", {
  schema: z.object({ exportId: z.string().uuid() }),
});

let testDb: TestDb;
let ownerId: string;
let businessId: string;

beforeAll(async () => {
  testDb = await startTestDb();
  // No real kind has a row yet (B173 adds this one in its migration).
  await testDb.admin`
    insert into platform.queue_kinds (kind, action) values ('exports.build', 'export.run')
    on conflict do nothing`;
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
  const queue = await testDb.admin<{ kind: string; payload: unknown }[]>`
    select kind, payload from platform.queue where business_id = ${businessId}`;
  const goals = await testDb.admin<{ goal_cents: string }[]>`
    select goal_cents::text from analytics.monthly_goals
     where business_id = ${businessId} and user_id = ${ownerId}`;
  return {
    rows: queue.map((r) => ({ kind: r.kind, payload: r.payload })),
    goals: goals.map((r) => Number(r.goal_cents)),
  };
}

// Each test reads the rows before and compares, so it passes alone or after the other.
describe("enqueue in the caller's transaction", () => {
  it("given a kind row and an owner's change with an enqueue of that kind in one `asCaller` call, when the call commits, then the queue row is saved with the kind name and payload", async () => {
    const db = testDb.openDb(1);
    const exportId = randomUUID();
    const before = await saved();

    await db.asCaller(ownerId, async (query) => {
      await query("select analytics.set_monthly_goal($1, $2)", [businessId, 450_000]);
      await enqueue(query, exportsBuild, { businessId, payload: { exportId } });
    });

    expect(await saved()).toEqual({
      rows: [...before.rows, { kind: "exports.build", payload: { exportId } }],
      goals: [450_000],
    });
  });

  it("given an owner's change and an enqueue in one `asCaller` call, when the call throws after the enqueue, then no queue row is saved", async () => {
    const db = testDb.openDb(1);
    const exportId = randomUUID();
    const before = await saved();

    const call = db.asCaller(ownerId, async (query) => {
      await query("select analytics.set_monthly_goal($1, $2)", [businessId, 999_900]);
      await enqueue(query, exportsBuild, { businessId, payload: { exportId } });
      throw new Error("later step failed");
    });

    await expect(call).rejects.toThrow("later step failed");
    expect(await saved()).toEqual(before);
  });

  it("given a tech without the kind's action, when they enqueue it in an `asCaller` call, then it is refused with forbidden and no queue row is saved", async () => {
    const techId = await testDb.signUp("+15125558173");
    await testDb.admin`
      insert into identity.users (id, phone, name) values (${techId}, '+15125558173', 'Tech')`;
    await testDb.admin`
      insert into identity.memberships (business_id, user_id, role_id, active)
      select ${businessId}, ${techId}, id, true from identity.roles
       where business_id = ${businessId} and key = 'technician'`;
    const db = testDb.openDb(1);
    const before = await saved();

    const call = db.asCaller(techId, (query) =>
      enqueue(query, exportsBuild, { businessId, payload: { exportId: randomUUID() } }),
    );

    await expect(call).rejects.toMatchObject({ kind: "forbidden" });
    expect(await saved()).toEqual(before);
  });

  it("given a kind defined in code with no row in `platform.queue_kinds`, when an owner enqueues it in an `asCaller` call, then it is refused with forbidden and no queue row is saved", async () => {
    const db = testDb.openDb(1);
    const before = await saved();

    const call = db.asCaller(ownerId, (query) =>
      enqueue(query, unlisted, { businessId, payload: { exportId: randomUUID() } }),
    );

    await expect(call).rejects.toMatchObject({ kind: "forbidden" });
    expect(await saved()).toEqual(before);
  });
});
