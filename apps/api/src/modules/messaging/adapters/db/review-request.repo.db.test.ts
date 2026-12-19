// Specs: agent-os/specs/2026-12-19-0430-scheduled-sends-queue (B201),
// agent-os/specs/2026-12-19-0215-review-request-email (B127). Runs with `pnpm test:db`: a job
// closed done through the real route plans a review request and its 'messaging.review_request'
// queue item; once the close is 2 hours and 1 minute back, the queue worker runs the item
// through the messaging handler, which reads messaging.review_request_email and sends through
// the email port. The SQL rules are in supabase/tests/scheduled_sends_queue.sql and
// review_request_email.sql.
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFakeEmailSender } from "../../../../integrations/email";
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
  return { businessId, jobId, dani };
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
      update identity.businesses set google_place_id = 'ChIJabc-123_x' where id = ${s.businessId}`;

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
      idempotencyKey: `review-request-${s.jobId}`,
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
