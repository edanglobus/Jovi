// Spec: agent-os/specs/2026-12-20-1800-evening-summary (B294, acceptance "Handler (API, with
// fakes)", DB line). The planner's 'messaging.evening_summary' item on a real Postgres as
// jovi_api, run by the queue worker, with the fake push.
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFakePushSender } from "../../../../integrations/push";
import { createLogger } from "../../../../platform/logger";
import { createFakeErrorReporter } from "../../../../platform/monitoring";
import { outsideTransaction } from "../../../../platform/outside-transaction";
import { createQueueWorker } from "../../../../platform/queue";
import { createTestEmailCap, startTestDb, type TestDb } from "../../../../platform/testing";
import { createMessagingModule, messagingQueueHandlers } from "../../index";

let testDb: TestDb;
let ownerId: string;
let businessId: string;

const silent = createLogger("fatal", {}, () => undefined);

// The planner sends at 19:00 local and the job closed a minute ago must fall on that local day,
// so the business needs a zone where it is now between 02:00 and 17:59. A fixed zone made the
// test fail every day from 19:00 Chicago to local midnight.
const ZONES = [
  "Pacific/Honolulu",
  "America/Los_Angeles",
  "America/Chicago",
  "America/Sao_Paulo",
  "Europe/London",
  "Asia/Jerusalem",
  "Asia/Dubai",
  "Asia/Dhaka",
  "Asia/Shanghai",
  "Australia/Brisbane",
  "Pacific/Auckland",
];

function zoneBeforeSendTime(now: Date): string {
  const zone = ZONES.find((timeZone) => {
    const hour = Number(
      new Intl.DateTimeFormat("en-US", { timeZone, hour: "numeric", hourCycle: "h23" }).format(now),
    );
    return hour >= 2 && hour < 18;
  });
  if (!zone) throw new Error("no test time zone before the evening send time");
  return zone;
}

beforeAll(async () => {
  testDb = await startTestDb();
  ownerId = await testDb.signUp("+15125558294");
  const { bearer } = await testDb.tokenFor(ownerId);
  businessId = randomUUID();
  const created = await testDb.app().request("/v1/businesses", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${bearer}` },
    body: JSON.stringify({
      id: businessId,
      name: "Lone Star Locks",
      timeZone: zoneBeforeSendTime(new Date()),
      tradePack: "locksmith",
    }),
  });
  expect(created.status, await created.clone().text()).toBe(201);
  const customerId = randomUUID();
  const jobId = randomUUID();
  await testDb.admin`
    insert into customers.customers (id, business_id, phone, name, last_address, job_count)
    values (${customerId}, ${businessId}, '+15125559294', 'Carla', '1 Main St', 1)`;
  await testDb.admin`
    insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by)
    select ${jobId}, ${businessId}, ${customerId}, id, '1 Main St', ${ownerId}
      from jobs.job_types where business_id = ${businessId} order by sort limit 1`;
  // Closed done a minute ago ($95.50 cash), set with no trigger as a closed job looks.
  await testDb.admin.begin(async (sql) => {
    await sql`set local session_replication_role = replica`;
    await sql`
      update jobs.jobs
         set status = 'done', closed_at = now() - interval '1 minute', amount_cents = 9550,
             payment_method = 'cash', paid_to = 'tech', tech_percent = 40,
             tech_share_cents = 3820, business_share_cents = 5730
       where id = ${jobId}`;
  });
}, 120_000);

afterAll(async () => {
  await testDb?.stop();
});

describe("evening summary item on Postgres", () => {
  it("Given a real business with a done job, when the planner's item is due and the queue worker runs, then the push fake gets one evening summary for the owner (DB test)", async () => {
    await testDb.admin`select messaging.plan_evening_summaries()`;
    await testDb.admin`
      update platform.queue set run_at = now() - interval '1 second'
       where business_id = ${businessId} and kind = 'messaging.evening_summary'`;
    const db = testDb.openDb(1);
    const push = createFakePushSender();
    const reporter = createFakeErrorReporter();
    const messaging = createMessagingModule({
      emailCap: createTestEmailCap(),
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
    const worker = createQueueWorker({
      db,
      handlers: messagingQueueHandlers(messaging),
      logger: silent,
      errorReporter: reporter,
    });

    await worker.runDue();

    expect(
      push.sent.map(({ userId, category, jobId, text }) => ({
        userId,
        category,
        jobId,
        title: text?.title,
      })),
    ).toEqual([
      { userId: ownerId, category: "evening_summary", jobId: null, title: "Lone Star Locks today" },
    ]);
    const items = await testDb.admin<{ state: string }[]>`
      select state from platform.queue
       where business_id = ${businessId} and kind = 'messaging.evening_summary'`;
    expect(items.map((row) => row.state)).toEqual(["done"]);
    expect(reporter.captured).toEqual([]);
  });
});
