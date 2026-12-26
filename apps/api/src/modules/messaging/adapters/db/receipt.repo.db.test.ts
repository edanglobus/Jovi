// Spec: agent-os/specs/2026-12-19-0135-receipt-email (B126). Runs with `pnpm test:db`: a job
// closed done through the real route, whose receipt is asked for, is delivered by the outbox to the messaging
// listener, which reads messaging.receipt_email and sends through the email port.
// The SQL rules are in supabase/tests/receipt_email.sql.
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createFakeEmailSender,
  type EmailSender,
  EmailSendFailed,
} from "../../../../integrations/email";
import { queueReceipt, startTestDb, type TestDb } from "../../../../platform/testing";

let db: TestDb;

beforeAll(async () => {
  db = await startTestDb();
}, 120_000);

afterAll(async () => {
  await db?.stop();
});

let phoneCount = 0;
const nextPhone = () => `+1512561${String(2600 + phoneCount++).padStart(4, "0")}`;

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
async function arrivedJobOfDani(app: App) {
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

  const [type] = await db.admin<{ id: string; name: string }[]>`
    select id, name from jobs.job_types where business_id = ${businessId} and fields = '[]'::jsonb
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
      phone: "+15125612699",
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
  expect(assigned.status).toBe(200);
  for (const status of ["on_the_way", "arrived"]) {
    const moved = await send(app, dani, "POST", `/v1/jobs/${jobId}/status`, { businessId, status });
    expect(moved.status, await moved.clone().text()).toBe(200);
  }
  return { businessId, jobId, dani, owner, jobType: String(type?.name) };
}

/** Closes the job, then writes the event its receipt goes out by (B717: the close itself writes none). */
const closeDone = async (
  app: App,
  s: { businessId: string; jobId: string; dani: string },
  customerEmail?: string,
) => {
  const closed = await send(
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
      ...(customerEmail ? { customerEmail } : {}),
    },
    randomUUID(),
  );
  await queueReceipt(db.admin, s.jobId);
  return closed;
};

const jobDoneRows = (jobId: string) => db.admin<
  { state: string; attempts: number; event_id: string }[]
>`
  select state, attempts, payload ->> 'eventId' as event_id from platform.outbox
   where name = 'JobDone' and payload ->> 'jobId' = ${jobId}`;

describe("receipt email on a real database (B126)", () => {
  it("Given a done close with customerEmail, when JobDone is delivered, then the email saved by that close is the one used", async () => {
    const email = createFakeEmailSender();
    const app = db.app({ email } as Parameters<TestDb["app"]>[0]);
    const s = await arrivedJobOfDani(app);

    const closed = await closeDone(app, s, "maria@example.com");
    await app.outbox.deliverDue();

    expect(closed.status, await closed.clone().text()).toBe(200);
    const [event] = await db.admin<{ id: string }[]>`
      select id from jobs.job_events where job_id = ${s.jobId} and to_status = 'done'`;
    expect(await jobDoneRows(s.jobId)).toEqual([
      { state: "delivered", attempts: 1, event_id: event?.id },
    ]);
    const receipts = email.sent.filter((message) => message.subject.startsWith("Your receipt"));
    expect(receipts).toHaveLength(1);
    expect(receipts[0]).toMatchObject({
      to: "maria@example.com",
      subject: "Your receipt from Lock Pros",
      senderName: "Lock Pros",
      idempotencyKey: expect.stringMatching(new RegExp(`^receipt-${event?.id}-[0-9a-f]{16}$`)),
    });
    expect(receipts[0]?.text.startsWith("Thanks for choosing Lock Pros.")).toBe(true);
    expect(receipts[0]?.text).toContain("$370.00 paid");
  });

  it("Given a done close, when the email port is down, then the close still answers 200 with the same answer (the email never blocks the close)", async () => {
    const working = db.app({ email: createFakeEmailSender() } as Parameters<TestDb["app"]>[0]);
    const down: EmailSender = {
      send: async () => {
        throw new EmailSendFailed("unavailable", 503);
      },
    };
    const broken = db.app({ email: down } as Parameters<TestDb["app"]>[0]);
    const good = await arrivedJobOfDani(working);
    const s = await arrivedJobOfDani(broken);

    const closedWell = await closeDone(working, good, "maria@example.com");
    const closed = await closeDone(broken, s, "maria@example.com");
    await broken.outbox.deliverDue();

    expect(closed.status).toBe(200);
    const shape = (body: unknown) =>
      JSON.stringify(body, (key, value) =>
        key === "" || typeof value === "object" ? value : typeof value,
      );
    expect(shape(await closed.json())).toBe(shape(await closedWell.json()));
    const [job] = await db.admin<{ status: string }[]>`
      select status from jobs.jobs where id = ${s.jobId}`;
    expect(job?.status).toBe("done");
    // The listener threw, so the outbox keeps the row for a retry.
    expect((await jobDoneRows(s.jobId)).map(({ state }) => state)).toEqual(["waiting"]);
  });

  it("Given a tech closes their job done with customerEmail, when the close answers, then the answer has no customer email and no receipt link (contact stays hidden at close)", async () => {
    const email = createFakeEmailSender();
    const app = db.app({ email } as Parameters<TestDb["app"]>[0]);
    const s = await arrivedJobOfDani(app);

    const closed = await closeDone(app, s, "maria@example.com");

    const body = await closed.text();
    expect(closed.status).toBe(200);
    expect(body).not.toContain("maria@example.com");
    expect(body).not.toContain("/r/");
    expect(body).not.toMatch(/receipt/i);
    // The receipt itself did go (proof the email was taken and the link exists elsewhere).
    await app.outbox.deliverDue();
    expect(email.sent.some((message) => message.subject === "Your receipt from Lock Pros")).toBe(
      true,
    );
  });
});

// B319: the JobDone listener saves a "receipt sent" mark (messaging.receipt_sends) after the email
// goes out. The SQL rules are in supabase/tests/receipt_sent_mark.sql.
// Spec: agent-os/specs/2026-12-21-1122-receipt-sent-mark
// B692: a row without sent_at is a receipt that waits or failed.
const receiptSends = (jobId: string) => db.admin<{ business_id: string; sent_at: Date }[]>`
  select business_id, sent_at from messaging.receipt_sends
   where job_id = ${jobId} and sent_at is not null`;

/** Puts the job's JobDone back in the outbox, as a retry of the same event. */
const redeliver = (jobId: string) => db.admin`
  update platform.outbox set state = 'waiting', next_try_at = now() - interval '1 second'
   where name = 'JobDone' and payload ->> 'jobId' = ${jobId}`;

const refusingEmail = (reason: "rejected" | "unavailable"): EmailSender => ({
  send: async () => {
    throw new EmailSendFailed(reason, reason === "rejected" ? 422 : 503);
  },
});

describe("The receipt sent mark on a real database (B319)", () => {
  it("Given a done job whose customer gave an email, when the JobDone listener sends the receipt, then the job is marked receipt sent after the send", async () => {
    const email = createFakeEmailSender();
    const app = db.app({ email } as Parameters<TestDb["app"]>[0]);
    const s = await arrivedJobOfDani(app);
    const closed = await closeDone(app, s, "maria@example.com");
    expect(closed.status, await closed.clone().text()).toBe(200);
    const before = Date.now();

    await app.outbox.deliverDue();

    const after = Date.now();
    expect(email.sent.filter((message) => message.subject.startsWith("Your receipt"))).toHaveLength(
      1,
    );
    const rows = await receiptSends(s.jobId);
    expect(rows.map((row) => row.business_id)).toEqual([s.businessId]);
    const sentAt = rows[0]?.sent_at.getTime() ?? Number.NaN;
    expect(sentAt).toBeGreaterThanOrEqual(before - 1000);
    expect(sentAt).toBeLessThanOrEqual(after + 1000);
  }, 60_000);

  it("Given a done job whose customer gave no email, when the listener runs, then no receipt sent mark is saved", async () => {
    const email = createFakeEmailSender();
    const app = db.app({ email } as Parameters<TestDb["app"]>[0]);
    const s = await arrivedJobOfDani(app);
    const closed = await closeDone(app, s);
    expect(closed.status, await closed.clone().text()).toBe(200);

    await app.outbox.deliverDue();

    expect((await jobDoneRows(s.jobId)).map(({ state }) => state)).toEqual(["delivered"]);
    expect(await receiptSends(s.jobId)).toEqual([]);
  }, 60_000);

  it("Given the provider refuses the send for good (not retried), when the listener runs, then no receipt sent mark is saved", async () => {
    const app = db.app({ email: refusingEmail("rejected") } as Parameters<TestDb["app"]>[0]);
    const s = await arrivedJobOfDani(app);
    const closed = await closeDone(app, s, "maria@example.com");
    expect(closed.status, await closed.clone().text()).toBe(200);

    await app.outbox.deliverDue();

    expect((await jobDoneRows(s.jobId)).map(({ state }) => state)).toEqual(["delivered"]);
    expect(await receiptSends(s.jobId)).toEqual([]);
  }, 60_000);

  it("Given the provider is unavailable, when the listener runs, then no mark is saved and the listener throws so the outbox retries", async () => {
    const app = db.app({ email: refusingEmail("unavailable") } as Parameters<TestDb["app"]>[0]);
    const s = await arrivedJobOfDani(app);
    const closed = await closeDone(app, s, "maria@example.com");
    expect(closed.status, await closed.clone().text()).toBe(200);

    await app.outbox.deliverDue();

    expect((await jobDoneRows(s.jobId)).map(({ state }) => state)).toEqual(["waiting"]);
    expect(await receiptSends(s.jobId)).toEqual([]);
  }, 60_000);

  it("Given the same JobDone twice, when the listener sends both times, then one mark is saved, with the first time", async () => {
    const email = createFakeEmailSender();
    const app = db.app({ email } as Parameters<TestDb["app"]>[0]);
    const s = await arrivedJobOfDani(app);
    const closed = await closeDone(app, s, "maria@example.com");
    expect(closed.status, await closed.clone().text()).toBe(200);
    await app.outbox.deliverDue();
    const first = await receiptSends(s.jobId);
    await redeliver(s.jobId);

    await app.outbox.deliverDue();

    const receipts = email.sent.filter((message) => message.subject.startsWith("Your receipt"));
    expect(receipts).toHaveLength(2);
    expect(first).toHaveLength(1);
    const rows = await receiptSends(s.jobId);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.sent_at.getTime()).toBe(first[0]?.sent_at.getTime());
  }, 60_000);

  it("Given a mark for a job of business A, when business B's job with the same id is read, then it has no mark", async () => {
    const email = createFakeEmailSender();
    const app = db.app({ email } as Parameters<TestDb["app"]>[0]);
    const a = await arrivedJobOfDani(app);
    const b = await arrivedJobOfDani(app);
    const closed = await closeDone(app, a, "maria@example.com");
    expect(closed.status, await closed.clone().text()).toBe(200);
    await app.outbox.deliverDue();

    const [read] = await db.admin<{ own: Date | null; other: Date | null }[]>`
      select messaging.receipt_sent_at(${a.businessId}, ${a.jobId}) as own,
             messaging.receipt_sent_at(${b.businessId}, ${a.jobId}) as other`;

    expect(read?.own).toBeInstanceOf(Date);
    expect(read?.other).toBeNull();
  }, 60_000);
});

// B692: the job says that its receipt waits or failed. The rules are in
// supabase/tests/receipt_email_waits.sql.
// Spec: agent-os/specs/2026-12-26-0810-receipt-email-waits
describe("a receipt that waits or failed, on a real database (B692)", () => {
  /** What the owner reads on the job. */
  async function marksOf(app: App, s: { businessId: string; jobId: string; owner: string }) {
    const read = await send(app, s.owner, "GET", `/v1/jobs/${s.jobId}?businessId=${s.businessId}`);
    expect(read.status, await read.clone().text()).toBe(200);
    const { job } = (await read.json()) as { job: Record<string, unknown> };
    const { receiptWaitsUntil, receiptFailedAt, reviewRequestWaitsUntil } = job;
    return { receiptWaitsUntil, receiptFailedAt, reviewRequestWaitsUntil };
  }
  const none = { receiptWaitsUntil: null, receiptFailedAt: null, reviewRequestWaitsUntil: null };

  it("Given a full day or Resend's quota used up, when the receipt is tried, then the owner reads on the job when it goes out, and nothing once it went", async () => {
    const working = createFakeEmailSender();
    const provider = { quota: true };
    const app = db.app({
      email: {
        send: async (message) => {
          if (provider.quota) throw new EmailSendFailed("quota", 429);
          return working.send(message);
        },
      },
    } as Parameters<TestDb["app"]>[0]);
    const s = await arrivedJobOfDani(app);
    const closed = await closeDone(app, s, "maria@example.com");
    expect(closed.status, await closed.clone().text()).toBe(200);

    await app.outbox.deliverDue();
    const waiting = await marksOf(app, s);
    provider.quota = false;
    await redeliver(s.jobId);
    await app.outbox.deliverDue();
    const sent = await marksOf(app, s);

    // One minute past the next UTC midnight.
    expect(waiting).toEqual({
      ...none,
      receiptWaitsUntil: expect.stringMatching(/T00:01:00\.000Z$/),
    });
    expect(sent).toEqual(none);
    expect(await receiptSends(s.jobId)).toHaveLength(1);
  }, 60_000);

  it("Given the provider refuses the receipt, then the owner reads on the job that it failed", async () => {
    const app = db.app({ email: refusingEmail("rejected") } as Parameters<TestDb["app"]>[0]);
    const s = await arrivedJobOfDani(app);
    const closed = await closeDone(app, s, "maria@example.com");
    expect(closed.status, await closed.clone().text()).toBe(200);

    await app.outbox.deliverDue();

    expect(await marksOf(app, s)).toEqual({ ...none, receiptFailedAt: expect.any(String) });
  }, 60_000);
});
