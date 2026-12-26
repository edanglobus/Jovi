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
import {
  createTestEmailCap,
  createTestUses,
  startTestDb,
  type TestDb,
} from "../../../../platform/testing";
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

interface DoneJob {
  cents: number;
  method: string;
  /** 800 is 8%. */
  rate?: number;
}

/** A business and its owner, with these jobs closed done a minute ago. */
async function shopWithDone(phone: string, customerPhone: string, done: DoneJob[]) {
  const ownerId = await testDb.signUp(phone);
  const { bearer } = await testDb.tokenFor(ownerId);
  const businessId = randomUUID();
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
  await testDb.admin`
    insert into customers.customers (id, business_id, phone, name, last_address, job_count)
    values (${customerId}, ${businessId}, ${customerPhone}, 'Carla', '1 Main St', 1)`;
  for (const { cents, method, rate = null } of done) {
    const jobId = randomUUID();
    const tax = rate === null ? null : Math.floor((cents * rate + 5000) / 10_000);
    await testDb.admin`
      insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by)
      select ${jobId}, ${businessId}, ${customerId}, id, '1 Main St', ${ownerId}
        from jobs.job_types where business_id = ${businessId} order by sort limit 1`;
    // Set with no trigger, as a closed job looks.
    await testDb.admin.begin(async (sql) => {
      await sql`set local session_replication_role = replica`;
      await sql`
        update jobs.jobs
           set status = 'done', closed_at = now() - interval '1 minute', amount_cents = ${cents},
               tax_basis_points = ${rate}, tax_cents = ${tax}, payment_method = ${method},
               paid_to = 'business', tech_percent = 0, tech_share_cents = 0,
               business_share_cents = ${cents}
         where id = ${jobId}`;
    });
  }
  return { ownerId, businessId };
}

beforeAll(async () => {
  testDb = await startTestDb();
  // $95.50 cash.
  ({ ownerId, businessId } = await shopWithDone("+15125558294", "+15125559294", [
    { cents: 9550, method: "cash" },
  ]));
}, 120_000);

afterAll(async () => {
  await testDb?.stop();
});

/** Plans the summaries, makes this business's item due and runs the queue worker once. */
async function sendSummaryOf(businessId: string) {
  await testDb.admin`select messaging.plan_evening_summaries()`;
  await testDb.admin`
    update platform.queue set run_at = now() - interval '1 second'
     where business_id = ${businessId} and kind = 'messaging.evening_summary'`;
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
  const worker = createQueueWorker({
    db,
    handlers: messagingQueueHandlers(messaging),
    logger: silent,
    errorReporter: reporter,
  });

  await worker.runDue();
  return { push, reporter };
}

describe("evening summary item on Postgres", () => {
  it("Given a real business with a done job, when the planner's item is due and the queue worker runs, then the push fake gets one evening summary for the owner (DB test)", async () => {
    const { push, reporter } = await sendSummaryOf(businessId);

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

  // Spec: agent-os/specs/2026-12-26-0900-tax-on-top/b721.md (B721).
  it("R18. Given taxed jobs, then the evening push says what came in with the tax, and the total equals its methods' sum", async () => {
    // 8.25% of $30.00 is 247.5 cents, half a cent up.
    const shop = await shopWithDone("+15125558295", "+15125559295", [
      { cents: 10_000, method: "cash", rate: 800 },
      { cents: 5000, method: "cash" },
      { cents: 3000, method: "card", rate: 825 },
    ]);

    const { push, reporter } = await sendSummaryOf(shop.businessId);

    const sent = push.sent.filter((one) => one.userId === shop.ownerId);
    expect(sent.map((one) => one.text?.body)).toEqual([
      "3 jobs done · $190.48 in: cash $158, card $32.48 · 0 open",
    ]);
    expect(reporter.captured).toEqual([]);
  });
});
