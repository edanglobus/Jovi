// Specs: agent-os/specs/2026-12-19-0430-scheduled-sends-queue (B201),
// agent-os/specs/2026-12-19-0215-review-request-email (B127). Runs with `pnpm test:db`: a job
// closed done through the real route plans a review request and its 'messaging.review_request'
// queue item; once the close is 2 hours and 1 minute back, the queue worker runs the item
// through the messaging handler, which reads messaging.review_request_email and sends through
// the email port. The SQL rules are in supabase/tests/scheduled_sends_queue.sql and
// review_request_email.sql.
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFakeEmailSender, EmailSendFailed } from "../../../../integrations/email";
import type { LogFields, Logger } from "../../../../platform/logger";
import { startTestDb, type TestDb } from "../../../../platform/testing";

let db: TestDb;

beforeAll(async () => {
  db = await startTestDb();
}, 120_000);

afterAll(async () => {
  await db?.stop();
});

let phoneCount = 0;
const nextPhone = () => `+1512562${String(2700 + phoneCount++).padStart(4, "0")}`;

type App = ReturnType<TestDb["app"]>;

const send = (
  app: App,
  bearer: string,
  method: string,
  path: string,
  body?: unknown,
  key?: string,
) =>
  app.request(path, {
    method,
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${bearer}`,
      ...(key ? { "idempotency-key": key } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

/**
 * Lock Pros (with a postal address), its tech Dani (joined by invite) and an arrived job of
 * Dani's for a customer who gave no email yet.
 */
async function arrivedJob(app: App) {
  const ownerId = await db.signUp(nextPhone());
  const businessId = randomUUID();
  const created = await send(app, (await db.tokenFor(ownerId)).bearer, "POST", "/v1/businesses", {
    id: businessId,
    name: "Lock Pros",
    timeZone: "America/Chicago",
    tradePack: "locksmith",
  });
  expect(created.status).toBe(201);
  await db.admin`
    update identity.businesses
       set address_street = '412 7th St', address_unit = 'Suite 2', address_city = 'Austin',
           address_region = 'TX', address_postal_code = '78701', address_country = 'US'
     where id = ${businessId}`;
  const owner = (await db.tokenFor(ownerId)).bearer;

  const daniPhone = nextPhone();
  const daniId = await db.signUp(daniPhone);
  const invite = await send(app, owner, "POST", "/v1/invites", {
    businessId,
    phone: daniPhone,
    name: "Dani",
  });
  expect(invite.status).toBe(201);
  const { token } = (await invite.json()) as { token: string };
  const joined = await send(app, (await db.tokenFor(daniId)).bearer, "POST", "/v1/invites/join", {
    token,
  });
  expect(joined.status).toBe(200);
  const dani = (await db.tokenFor(daniId)).bearer;

  const [type] = await db.admin<{ id: string }[]>`
    select id from jobs.job_types where business_id = ${businessId} and fields = '[]'::jsonb
     order by sort limit 1`;
  const jobId = randomUUID();
  const job = await send(
    app,
    owner,
    "POST",
    "/v1/jobs",
    {
      id: jobId,
      businessId,
      phone: "+15125622799",
      customerName: "Maria Garcia",
      address: "1 Main St",
      jobTypeId: type?.id,
      customFields: {},
      allowOpenJob: true,
    },
    jobId,
  );
  expect(job.status, await job.clone().text()).toBe(201);
  const assigned = await send(app, owner, "POST", `/v1/jobs/${jobId}/assign`, {
    businessId,
    techId: daniId,
    allowOverlap: true,
  });
  expect(assigned.status, await assigned.clone().text()).toBe(200);
  for (const status of ["on_the_way", "arrived"]) {
    const moved = await send(app, dani, "POST", `/v1/jobs/${jobId}/status`, {
      businessId,
      status,
    });
    expect(moved.status, await moved.clone().text()).toBe(200);
  }
  return { businessId, jobId, dani, owner };
}

const closeDone = (app: App, s: { businessId: string; jobId: string; dani: string }) =>
  send(
    app,
    s.dani,
    "POST",
    `/v1/jobs/${s.jobId}/close`,
    {
      businessId: s.businessId,
      result: "done",
      amountCents: 37000,
      parts: [],
      paymentMethod: "cash",
      customerEmail: "maria@example.com",
    },
    randomUUID(),
  );

/** Moves the close (and so its queue item's run_at, close plus 2 hours) back by `ago`. */
async function closedAgo(jobId: string, ago: string) {
  await db.admin`
    update messaging.review_requests set closed_at = now() - ${ago}::interval
     where job_id = ${jobId}`;
  await db.admin`
    update platform.queue set run_at = now() - ${ago}::interval + interval '2 hours'
     where kind = 'messaging.review_request' and payload ->> 'jobId' = ${jobId}`;
}

const items = (jobId: string) => db.admin<{ state: string }[]>`
  select state from platform.queue
   where kind = 'messaging.review_request' and payload ->> 'jobId' = ${jobId}`;

const reviewEmails = <T extends { subject: string }>(sent: T[]) =>
  sent.filter((message) => message.subject.startsWith("How did"));

describe("review request email on the queue, on a real database (B201)", () => {
  it("Given a real close 2 hours and 1 minute back, when the queue worker runs, then the review request email reaches the email fake (DB test)", async () => {
    const email = createFakeEmailSender();
    const app = db.app({ email } as Parameters<TestDb["app"]>[0]);
    const s = await arrivedJob(app);
    await db.admin`
      update identity.businesses set google_place_id = 'ChIJabc-123_x', google_place_name = name
       where id = ${s.businessId}`;

    const closed = await closeDone(app, s);
    await app.queue.runDue();
    const tooEarly = reviewEmails(email.sent).length;
    await closedAgo(s.jobId, "2 hours 1 minute");
    await app.queue.runDue();

    expect(closed.status, await closed.clone().text()).toBe(200);
    expect(tooEarly).toBe(0);
    expect(await items(s.jobId)).toEqual([{ state: "done" }]);
    const sent = reviewEmails(email.sent);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({
      to: "maria@example.com",
      subject: "How did Lock Pros do?",
      senderName: "Lock Pros",
      idempotencyKey: expect.stringMatching(new RegExp(`^review-request-${s.jobId}-[0-9a-f]{16}$`)),
    });
    expect(sent[0]?.text.startsWith("Thanks again for choosing Lock Pros.")).toBe(true);
    expect(sent[0]?.text).toContain(
      "https://search.google.com/local/writereview?placeid=ChIJabc-123_x",
    );
  });

  it("Given a business with no Place ID, when the queue worker runs the item, then nothing is sent (skipped, no_place_id) and the item is done", async () => {
    const email = createFakeEmailSender();
    const app = db.app({ email } as Parameters<TestDb["app"]>[0]);
    const s = await arrivedJob(app);

    const closed = await closeDone(app, s);
    await closedAgo(s.jobId, "2 hours 1 minute");
    await app.queue.runDue();

    expect(closed.status).toBe(200);
    expect(await items(s.jobId)).toEqual([{ state: "done" }]);
    expect(reviewEmails(email.sent)).toHaveLength(0);
  });
});

// B295: the owner sets the Google place through the API (Business details), end to end.
// Spec: agent-os/specs/2026-12-20-2025-google-review-link (Review email)

/** Keeps every log line, so a skip's reason can be read. */
function captureLogger() {
  const lines: { message: string; fields: LogFields }[] = [];
  const make = (bound: LogFields): Logger => {
    const at = (message: string, fields?: LogFields) => {
      lines.push({ message, fields: { ...bound, ...fields } });
    };
    return {
      debug: at,
      info: at,
      warn: at,
      error: at,
      fatal: at,
      child: (fields) => make({ ...bound, ...fields }),
    };
  };
  return { logger: make({}), lines };
}

const googlePlace = {
  placeId: "ChIJlock-Pros_295",
  name: "Lock Pros",
  address: "412 7th St, Austin, TX",
};

describe("review request email with the owner's Google place (B295)", () => {
  it("Given a business whose owner saved a Google place, when a done job's review request item runs, then the email links to https://search.google.com/local/writereview?placeid=<that Place ID>", async () => {
    const email = createFakeEmailSender();
    const app = db.app({ email } as Parameters<TestDb["app"]>[0]);
    const s = await arrivedJob(app);
    const saved = await send(app, s.owner, "PATCH", `/v1/businesses/${s.businessId}`, {
      googlePlace,
    });

    const closed = await closeDone(app, s);
    await closedAgo(s.jobId, "2 hours 1 minute");
    await app.queue.runDue();

    expect(saved.status, await saved.clone().text()).toBe(200);
    expect(closed.status).toBe(200);
    const sent = reviewEmails(email.sent);
    expect(sent).toHaveLength(1);
    expect(sent[0]?.text).toContain(
      `https://search.google.com/local/writereview?placeid=${googlePlace.placeId}`,
    );
  });

  it("Given the owner cleared the Google place, when a done job's review request item runs, then no email is sent (reason no_place_id)", async () => {
    const email = createFakeEmailSender();
    const { logger, lines } = captureLogger();
    const app = db.app({ email, logger } as Parameters<TestDb["app"]>[0]);
    const s = await arrivedJob(app);
    const path = `/v1/businesses/${s.businessId}`;
    const saved = await send(app, s.owner, "PATCH", path, { googlePlace });
    const cleared = await send(app, s.owner, "PATCH", path, { googlePlace: null });

    const closed = await closeDone(app, s);
    await closedAgo(s.jobId, "2 hours 1 minute");
    await app.queue.runDue();

    expect([saved.status, cleared.status]).toEqual([200, 200]);
    expect(closed.status).toBe(200);
    expect(await items(s.jobId)).toEqual([{ state: "done" }]);
    expect(reviewEmails(email.sent)).toHaveLength(0);
    const skips = lines.filter(
      (line) => line.message === "review request email skipped" && line.fields.jobId === s.jobId,
    );
    expect(skips.map((line) => line.fields.reason)).toEqual(["no_place_id"]);
  });
});

// B692: the review request's wait is saved. When the job shows it is in
// supabase/tests/receipt_email_waits.sql.
// Spec: agent-os/specs/2026-12-26-0810-receipt-email-waits
describe("a review request that waits, on a real database (B692)", () => {
  it("Given a full day or Resend's quota used up, when the review request is tried, then the wait is saved with the time it goes out", async () => {
    const app = db.app({
      email: {
        send: async () => {
          throw new EmailSendFailed("quota", 429);
        },
      },
    } as Parameters<TestDb["app"]>[0]);
    const s = await arrivedJob(app);
    await db.admin`
      update identity.businesses set google_place_id = 'ChIJabc-123_x', google_place_name = name
       where id = ${s.businessId}`;
    const closed = await closeDone(app, s);
    expect(closed.status, await closed.clone().text()).toBe(200);
    await closedAgo(s.jobId, "2 hours 1 minute");

    await app.queue.runDue();

    expect(await items(s.jobId)).toEqual([{ state: "waiting" }]);
    const [row] = await db.admin<{ waits_until: Date | null }[]>`
      select waits_until from messaging.review_requests where job_id = ${s.jobId}`;
    // One minute past the next UTC midnight.
    expect(row?.waits_until?.toISOString()).toMatch(/T00:01:00\.000Z$/);
  }, 60_000);
});

// The backfill step of 20261219182100 runs once and is dropped, so this database stops before
// it, writes what the B127 sweep left behind, then runs the rest.
describe("review request backfill when the queue migration runs (B201)", () => {
  const BACKFILL_MIGRATION = "20261219182100";
  let old: TestDb;
  const businessId = randomUUID();
  const job = {
    closed3h: randomUUID(),
    closed1h: randomUUID(),
    closed25h: randomUUID(),
    waiting: randomUUID(),
    failed: randomUUID(),
    delivered: randomUUID(),
  };
  let seededAt: Date;

  const queued = (jobId: string) => old.admin<{ runAt: Date; requestedBy: string | null }[]>`
    select run_at as "runAt", requested_by as "requestedBy" from platform.queue
     where kind = 'messaging.review_request' and payload ->> 'jobId' = ${jobId}
       and business_id = ${businessId} and state = 'waiting'`;
  const outbox = () => old.admin<{ jobId: string; state: string }[]>`
    select payload ->> 'jobId' as "jobId", state from platform.outbox
     where name = 'ReviewRequestDue' order by state`;

  beforeAll(async () => {
    old = await startTestDb({ stopBefore: BACKFILL_MIGRATION });
    await old.admin`
      insert into identity.businesses (id, name, time_zone)
      values (${businessId}, 'Lock Pros', 'America/Chicago')`;
    // Rows only: no jobs behind them (foreign key triggers off), as the backfill reads ids only.
    await old.admin.begin(async (tx) => {
      await tx`set local session_replication_role = replica`;
      await tx`
        insert into messaging.review_requests (business_id, job_id, closed_at) values
          (${businessId}, ${job.closed3h}, now() - interval '3 hours'),
          (${businessId}, ${job.closed1h}, now() - interval '1 hour'),
          (${businessId}, ${job.closed25h}, now() - interval '25 hours')`;
      await tx`
        insert into platform.outbox (business_id, name, payload, occurred_at, state) values
          (${businessId}, 'ReviewRequestDue', ${tx.json({ jobId: job.waiting })}, now(), 'waiting'),
          (${businessId}, 'ReviewRequestDue', ${tx.json({ jobId: "not-a-uuid" })}, now(), 'waiting'),
          (${businessId}, 'ReviewRequestDue', ${tx.json({ jobId: job.failed })}, now(), 'failed'),
          (${businessId}, 'ReviewRequestDue', ${tx.json({ jobId: job.delivered })}, now(), 'delivered')`;
    });
    const [seed] = await old.admin<{ now: Date }[]>`select now()`;
    if (!seed) throw new Error("no now() from the test database");
    seededAt = seed.now;
    await old.migrateRest();
  }, 120_000);

  afterAll(async () => {
    await old?.stop();
  });

  it("Given a review_requests row never queued and closed 3 hours ago, when the migration runs, then it gets one queue item due now with no requester and queued_at is set", async () => {
    const [item, ...more] = await queued(job.closed3h);
    const [row] = await old.admin<{ queued: boolean }[]>`
      select queued_at is not null as queued from messaging.review_requests
       where job_id = ${job.closed3h}`;
    expect(more).toHaveLength(0);
    expect(item?.requestedBy).toBeNull();
    expect(item?.runAt.getTime()).toBeGreaterThanOrEqual(seededAt.getTime());
    expect(item?.runAt.getTime()).toBeLessThanOrEqual(Date.now());
    expect(row?.queued).toBe(true);
  });

  it("Given a review_requests row never queued and closed 1 hour ago, when the migration runs, then it gets one queue item due at the close time plus 2 hours", async () => {
    const [diff] = await old.admin<{ minutes: number }[]>`
      select extract(epoch from q.run_at - r.closed_at)::int / 60 as minutes
        from platform.queue q
        join messaging.review_requests r on r.job_id::text = q.payload ->> 'jobId'
       where q.kind = 'messaging.review_request' and r.job_id = ${job.closed1h}`;
    expect(await queued(job.closed1h)).toHaveLength(1);
    expect(diff?.minutes).toBe(120);
  });

  it("Given a review_requests row never queued and closed more than 24 hours ago, when the migration runs, then no queue item is written and the row is not marked queued", async () => {
    const [row] = await old.admin<{ queued: boolean }[]>`
      select queued_at is not null as queued from messaging.review_requests
       where job_id = ${job.closed25h}`;
    expect(await queued(job.closed25h)).toHaveLength(0);
    expect(row?.queued).toBe(false);
  });

  it("Given ReviewRequestDue outbox rows, when the migration runs, then only the waiting one with a UUID jobId becomes a queue item due now; waiting and failed rows leave the outbox, delivered ones stay", async () => {
    const [item, ...more] = await queued(job.waiting);
    const [bad] = await old.admin<{ count: number }[]>`
      select count(*)::int as count from platform.queue
       where kind = 'messaging.review_request' and payload ->> 'jobId' = 'not-a-uuid'`;
    expect(more).toHaveLength(0);
    expect(item?.runAt.getTime()).toBeLessThanOrEqual(Date.now());
    expect(await queued(job.failed)).toHaveLength(0);
    expect(bad?.count).toBe(0);
    expect(await outbox()).toEqual([{ jobId: job.delivered, state: "delivered" }]);
  });

  it("Given the migrations ran, when the backfill step is looked up, then it is gone", async () => {
    const [found] = await old.admin<{ gone: boolean }[]>`
      select to_regprocedure('messaging.backfill_review_request_queue()') is null as gone`;
    expect(found?.gone).toBe(true);
  });
});
