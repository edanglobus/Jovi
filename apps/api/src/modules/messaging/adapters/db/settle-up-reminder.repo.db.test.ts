// Spec: agent-os/specs/2026-12-26-2340-settle-up-day-reminder (B809, acceptance "Handler (API)", DB line). The
// reminder's queue item on a real Postgres as jovi_api, run by the queue worker, with the fake push.
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFakePushSender } from "../../../../integrations/push";
import { createLogger } from "../../../../platform/logger";
import { createFakeErrorReporter } from "../../../../platform/monitoring";
import { outsideTransaction } from "../../../../platform/outside-transaction";
import { createQueueWorker } from "../../../../platform/queue";
import {
  createTestEmailCap,
  createTestUses,
  startTestDb,
  type TestDb,
} from "../../../../platform/testing";
import { createMessagingModule, messagingQueueHandlers } from "../../index";

let testDb: TestDb;
const silent = createLogger("fatal", {}, () => undefined);

beforeAll(async () => {
  testDb = await startTestDb();
}, 120_000);
afterAll(async () => {
  await testDb?.stop();
});

describe("settle-up reminder item on Postgres", () => {
  it("Given a real business with an open balance, when its item is due, then the owner's phone gets one reminder with the amount (DB test)", async () => {
    const ownerId = await testDb.signUp("+15125558809");
    const { bearer } = await testDb.tokenFor(ownerId);
    const techId = await testDb.signUp("+15125558810");
    const businessId = randomUUID();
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
    expect(created.status, await created.clone().text()).toBe(201);
    // Today is its settle-up day. The tech is no member, so the reminder has no name for them.
    await testDb.admin`
      update identity.businesses
         set settle_up_weekday = extract(dow from now() at time zone time_zone)
       where id = ${businessId}`;
    await testDb.admin.begin(async (sql) => {
      await sql`set local session_replication_role = replica`;
      await sql`
        insert into ledger.entries (business_id, tech_id, job_id, kind, cents)
        values (${businessId}, ${techId}, ${randomUUID()}, 'job', -31050)`;
    });
    await testDb.admin`
      insert into platform.queue (business_id, kind, payload, run_at)
      select id, 'messaging.settle_up_reminder',
             jsonb_build_object('day', (now() at time zone time_zone)::date), now() - interval '1 second'
        from identity.businesses where id = ${businessId}`;
    const db = testDb.openDb(1);
    const push = createFakePushSender();
    const reporter = createFakeErrorReporter();
    const messaging = createMessagingModule({
      emailCap: createTestEmailCap(),
      uses: createTestUses(),
      db,
      push,
      logger: silent,
      errorReporter: reporter,
      emailLinks: { secret: "test-email-link-secret-0123456789abcdef", publicApiUrl: "https://x" },
      pushReceipts: { read: async () => new Map() },
      email: outsideTransaction("email", {
        send: async () => ({ providerMessageId: "fake-1" }),
      }),
    });

    await createQueueWorker({
      db,
      handlers: messagingQueueHandlers(messaging),
      logger: silent,
      errorReporter: reporter,
    }).runDue();

    expect(
      push.sent.map(({ userId, category, jobId, text }) => ({ userId, category, jobId, text })),
    ).toEqual([
      {
        userId: ownerId,
        category: "settle_up_day",
        jobId: null,
        text: {
          title: "Settle-up day at Lone Star Locks",
          body: "Removed person owes you $310.50",
        },
      },
    ]);
    expect(reporter.captured).toEqual([]);
  });
});
