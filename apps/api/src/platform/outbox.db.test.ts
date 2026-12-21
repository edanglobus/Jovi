// Spec: agent-os/specs/2026-12-15-1150-outbox-cleanup (acceptance "Report", the warning lines)
// and agent-os/specs/2026-12-18-2230-queue-dropped-warning (acceptance "Warning", B248).
// pgTAP can't see warnings, so this reads them with a superuser client that collects notices.
import { randomUUID } from "node:crypto";
import postgres from "postgres";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { startTestDb, type TestDb } from "./testing";

let testDb: TestDb;
let owner: postgres.Sql;
let notices: postgres.Notice[] = [];

const businessId = randomUUID();
const failedIds = [randomUUID(), randomUUID()];
const parkedId = randomUUID();
const droppedId = randomUUID();

beforeAll(async () => {
  testDb = await startTestDb();
  // The cron job runs the cleanup as the owner: a second superuser client, same as admin.
  const { host, port, user, pass } = testDb.admin.options;
  owner = postgres({
    host,
    port,
    user,
    password: pass ?? undefined,
    database: testDb.name,
    max: 1,
    prepare: false,
    onnotice: (notice) => {
      notices.push(notice);
    },
  });
  await testDb.admin`
    insert into identity.businesses (id, name, time_zone)
    values (${businessId}, 'Lone Star Locks', 'America/Chicago')`;
}, 60_000);

afterAll(async () => {
  await owner?.end({ timeout: 5 });
  await testDb?.stop();
});

/** Runs the cleanup as the owner; gives the warnings it raised. */
async function runCleanup() {
  notices = [];
  await owner`select platform.clean_outbox_and_queue()`;
  return notices.filter((notice) => notice.severity === "WARNING");
}

describe("outbox cleanup report", () => {
  // Each test starts with no stuck rows, so it does not depend on another test's rows.
  beforeEach(async () => {
    await testDb.admin`delete from platform.outbox where state = 'failed'`;
    await testDb.admin`delete from platform.queue where state in ('parked', 'dropped')`;
  });

  it("given 2 `failed` outbox rows, 1 `parked` queue row and no `dropped` rows, when the cleanup runs, then it raises one warning `outbox cleanup: 2 failed events, 1 parked queue items, 0 dropped queue items` with no row id, event name, kind or payload value", async () => {
    for (const id of failedIds) {
      await testDb.admin`
        insert into platform.outbox (id, business_id, name, payload, occurred_at, state, last_error)
        values (${id}, ${businessId}, 'PaymentRecorded', '{"paymentId": "pay-secret-77"}', now(), 'failed', 'Error: boom')`;
    }
    await testDb.admin`
      insert into platform.queue (id, business_id, kind, payload, state, last_error)
      values (${parkedId}, ${businessId}, 'exports.build', '{"exportId": "exp-secret-88"}', 'parked', 'Error: boom')`;

    const warnings = await runCleanup();

    expect(warnings.map((warning) => warning.message)).toEqual([
      "outbox cleanup: 2 failed events, 1 parked queue items, 0 dropped queue items",
    ]);
    const text = JSON.stringify(warnings);
    for (const secret of [
      ...failedIds,
      parkedId,
      businessId,
      "PaymentRecorded",
      "exports.build",
      "pay-secret-77",
      "exp-secret-88",
    ]) {
      expect(text).not.toContain(secret);
    }
  });

  it("given 1 `dropped` queue row of today and no `failed` or `parked` rows, when the cleanup runs, then it raises one warning `outbox cleanup: 0 failed events, 0 parked queue items, 1 dropped queue items` with no row id, business id, requester id, kind, payload value or error text", async () => {
    const requesterId = await testDb.signUp("+15125550248");
    await testDb.admin`
      insert into identity.users (id, phone, name) values (${requesterId}, '+15125550248', 'Tech')
        on conflict (id) do update set name = excluded.name`;
    await testDb.admin`
      insert into platform.queue (id, business_id, kind, payload, state, done_at, requested_by, last_error)
      values (${droppedId}, ${businessId}, 'exports.build', '{"exportId": "exp-secret-99"}', 'dropped', now(), ${requesterId}, 'requester-secret-error')`;

    const warnings = await runCleanup();

    expect(warnings.map((warning) => warning.message)).toEqual([
      "outbox cleanup: 0 failed events, 0 parked queue items, 1 dropped queue items",
    ]);
    const text = JSON.stringify(warnings);
    for (const secret of [
      droppedId,
      businessId,
      requesterId,
      "exports.build",
      "exp-secret-99",
      "requester-secret-error",
    ]) {
      expect(text).not.toContain(secret);
    }
  });

  it("given no `failed`, `parked` or `dropped` rows, when the cleanup runs, then it raises no warning", async () => {
    const warnings = await runCleanup();

    expect(warnings).toEqual([]);
  });
});
