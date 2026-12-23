// B471: Continue and Hide at the same moment on a real Postgres. One caller at a time is
// supabase/tests/get_started.sql.
// Spec: agent-os/specs/2026-12-23-0043-trade-packs
import { randomUUID } from "node:crypto";
import type { GetStarted } from "@jovi/shared";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { startTestDb, type TestDb } from "../../../../platform/testing";

let db: TestDb;

beforeAll(async () => {
  db = await startTestDb();
}, 60_000);

afterAll(async () => {
  await db?.stop();
});

const HIDE = "select analytics.hide_get_started($1)";
const CONFIRM = "select analytics.confirm_get_started_setup($1)";

/** A new business where `first` has run but not committed when the route's `second` call comes. */
async function race(phone: string, first: string, second: "hide" | "confirm-setup") {
  const ownerId = await db.signUp(phone);
  const businessId = randomUUID();
  const post = async (path: string, body: object) =>
    db.app().request(path, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${(await db.tokenFor(ownerId)).bearer}`,
      },
      body: JSON.stringify(body),
    });
  const created = await post("/v1/businesses", {
    id: businessId,
    name: "Key Pro",
    timeZone: "America/Chicago",
    tradePack: "other",
  });
  expect(created.status, await created.clone().text()).toBe(201);

  let commit: () => void = () => undefined;
  const held = new Promise<void>((done) => {
    commit = done;
  });
  let ran: () => void = () => undefined;
  const firstRan = new Promise<void>((done) => {
    ran = done;
  });
  const firstCall = db.openDb(1).asCaller(ownerId, async (query) => {
    await query(first, [businessId]);
    ran();
    await held;
  });
  await Promise.race([firstRan, firstCall]);
  const secondCall = post(`/v1/get-started/${second}`, { businessId });
  try {
    await vi.waitFor(async () => {
      const waiting = await db.admin`
        select 1 from pg_stat_activity
         where datname = current_database() and cardinality(pg_blocking_pids(pid)) > 0`;
      expect(waiting).toHaveLength(1);
    });
  } finally {
    commit();
  }
  await firstCall;
  const response = await secondCall;
  expect(response.status, await response.clone().text()).toBe(200);
  const audits = await db.admin`
    select action from audit.log
     where business_id = ${businessId} and table_name = 'analytics.get_started'`;
  return { answer: (await response.json()) as GetStarted, audits: audits.length };
}

describe("confirm setup at the same moment (B471)", () => {
  it("Given a new business, when the owner confirms twice at the same moment, then both work and one audit row is written", async () => {
    const { answer, audits } = await race("+15125550471", CONFIRM, "confirm-setup");

    expect(answer).toMatchObject({ doneCount: 1, hidden: false });
    expect(audits).toBe(1);
  });

  it.each([
    ["Hide", "confirm", "+15125550472", HIDE, "confirm-setup"],
    ["confirm", "Hide", "+15125550473", CONFIRM, "hide"],
  ] as const)(
    "Given a new business, when a %s and a %s come at the same moment, then the step is done and the card is hidden",
    async (_first, _second, phone, first, second) => {
      const { answer, audits } = await race(phone, first, second);

      expect(answer).toMatchObject({ doneCount: 1, hidden: true, show: false });
      expect(audits).toBe(2);
    },
  );
});
