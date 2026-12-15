// B175: the real db marks its transactions. Spec: agent-os/specs/2026-12-15-1630-db-connections
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { insideTransaction } from "./db";
import { startTestDb, type TestDb } from "./testing";

let testDb: TestDb;

beforeAll(async () => {
  testDb = await startTestDb();
}, 60_000);

afterAll(async () => {
  await testDb?.stop();
});

describe("insideTransaction on a real db (B175)", () => {
  it("Given work running inside db.asCaller, when it asks insideTransaction(), then the answer is true; outside, false (real db)", async () => {
    const db = testDb.openDb(1);
    const userId = await testDb.signUp("+15125550175");

    const inside = await db.asCaller(userId, async (query) => {
      await query("select 1");
      return insideTransaction();
    });

    expect(inside).toBe(true);
    expect(insideTransaction()).toBe(false);
  });

  it("Given work running inside db.asSystem, when it asks insideTransaction(), then the answer is true (real db)", async () => {
    const db = testDb.openDb(1);

    const inside = await db.asSystem(async (query) => {
      await query("select 1");
      return insideTransaction();
    });

    expect(inside).toBe(true);
    expect(insideTransaction()).toBe(false);
  });
});
