// The daily email cap (B467) on a real database: what only a shared count can show, then the emails
// that go out by themselves (receipt, review request, on the way, feedback) from the real routes
// through the outbox and the queue. Invoices are in modules/documents/adapters/storage/
// invoice-files.db.test.ts, invites and codes in modules/identity/adapters/http/invites.routes.db.test.ts.
// Spec: agent-os/specs/2026-12-23-1045-daily-email-cap
import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeEmailSender, type EmailMessage, EmailSendFailed } from "../integrations/email";
import { createEmailCap } from "./email-cap";
import { createLogger } from "./logger";
import { createFakeErrorReporter } from "./monitoring";
import { createPostgresRateLimits } from "./rate-limit";
import { startTestDb, type TestDb } from "./testing";

let db: TestDb;
let pool: ReturnType<TestDb["openDb"]>;

// The API's clock starts yesterday, so the next midnights are never far ahead of the database's
// own clock (it refuses to move a row more than 25 hours).
const NOON = new Date();
NOON.setUTCDate(NOON.getUTCDate() - 1);
NOON.setUTCHours(12, 0, 0, 0);
/** One minute past UTC midnight, `days` midnights after NOON. */
const midnight = (days: number) =>
  new Date(Date.UTC(NOON.getUTCFullYear(), NOON.getUTCMonth(), NOON.getUTCDate() + days, 0, 1));

beforeAll(async () => {
  db = await startTestDb();
  pool = db.openDb(4);
}, 120_000);

// The workers claim any business's due row and the total is one for everyone: start empty.
beforeEach(async () => {
  await db.admin`delete from platform.rate_limit_counters`;
  await db.admin`update platform.outbox set state = 'delivered' where state = 'waiting'`;
  await db.admin`update platform.queue set state = 'done', done_at = now() where state = 'waiting'`;
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOON);
});

afterEach(() => {
  vi.useRealTimers();
});

afterAll(async () => {
  await db?.stop();
});

/** One API instance: its own pool and error reporter, the counters shared. */
function instance() {
  const rateLimits = createPostgresRateLimits({ db: db.openDb(), hmacSecret: "email-cap-secret" });
  const errorReporter = createFakeErrorReporter();
  const cap = createEmailCap({ rateLimits, logger: createLogger("fatal"), errorReporter });
  const take = (businessId: string = randomUUID(), key = `receipt-${randomUUID()}`) =>
    cap.take({ kind: "receipt", businessId, key });
  const fill = async (count: number) => {
    for (let n = 0; n < count; n++) expect(await take()).toBeNull();
  };
  const alerts = () => errorReporter.captured.map(({ error }) => (error as Error).message);
  return { take, fill, alerts };
}

describe("the daily email cap on a real database", () => {
  it("Given two API instances and one email left, when 5 emails are sent at once, then exactly one goes out", async () => {
    const [one, two] = [instance(), instance()];
    await one.fill(39);

    const answers = await Promise.all([one, two, one, two, one].map((api) => api.take()));

    expect(answers.filter((answer) => answer === null)).toHaveLength(1);
    expect(answers.filter((answer) => answer?.name === "email_total")).toHaveLength(4);
  });

  it("Given a full total, when several emails are held back, then `email_daily_cap_reached` is reported once that day, also with two instances", async () => {
    const [one, two] = [instance(), instance()];
    await one.fill(40);

    await Promise.all([one, two, one, two].map((api) => api.take()));
    await two.take();

    const reached = [...one.alerts(), ...two.alerts()].filter(
      (alert) => alert === "email_daily_cap_reached",
    );
    expect(reached).toHaveLength(1);
  });

  it("Given counted emails, when the counter table is read, then it holds no address, business id or email key", async () => {
    const api = instance();
    const businessId = randomUUID();
    const key = "receipt-maria@example.com";

    await api.take(businessId, key);

    const rows = await db.admin`select * from platform.rate_limit_counters`;
    const names = rows.map((row) => row.name);
    expect(names).toEqual(
      expect.arrayContaining(["email_once", "email_per_business", "email_total"]),
    );
    const table = JSON.stringify(rows);
    expect(table).not.toContain(businessId);
    expect(table).not.toMatch(/maria|receipt/);
  });
});

let phoneCount = 0;
const nextPhone = () => `+1512563${String(4600 + phoneCount++).padStart(4, "0")}`;

const feedback = {
  text: "The close button is hard to find",
  screen: "me/help",
  appVersion: "1.4.0+52",
  device: "iPhone 15, iOS 18.2",
};

function makeWorld() {
  const email = createFakeEmailSender();
  const lines: Record<string, unknown>[] = [];
  const provider = { down: false };
  const app = db.app({
    db: pool,
    email: {
      send: async (message: EmailMessage) => {
        if (provider.down) throw new EmailSendFailed("unavailable", 503);
        return email.send(message);
      },
    },
    supportEmail: "support@jovi.test",
    rateLimits: createPostgresRateLimits({ db: pool, hmacSecret: "email-cap-flow-secret" }),
    logger: createLogger("debug", {}, (line) => lines.push(JSON.parse(line))),
  });
  /** The emails whose subject starts like this. */
  const mails = (subject: string) => email.sent.filter((m) => m.subject.startsWith(subject));
  const call = (bearer: string, method: string, path: string, body?: unknown) =>
    app.request(path, {
      method,
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${bearer}`,
        "idempotency-key": randomUUID(),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  const ok = async (bearer: string, method: string, path: string, body?: unknown) => {
    const response = await call(bearer, method, path, body);
    expect(response.status, await response.clone().text()).toBeLessThan(300);
    return response;
  };
  return { app, lines, mails, ok, provider };
}
type World = ReturnType<typeof makeWorld>;

/** Lock Pros with a postal address and a Google place; the owner works their own jobs. */
async function shop(world: World) {
  const ownerId = await db.signUp(nextPhone());
  const businessId = randomUUID();
  await world.ok((await db.tokenFor(ownerId)).bearer, "POST", "/v1/businesses", {
    id: businessId,
    name: "Lock Pros",
    timeZone: "America/Chicago",
    tradePack: "locksmith",
  });
  await db.admin`
    update identity.businesses
       set address_street = '412 7th St', address_city = 'Austin', address_region = 'TX',
           address_postal_code = '78701', address_country = 'US',
           google_place_id = 'ChIJabc-123_x', google_place_name = name
     where id = ${businessId}`;
  const { bearer: owner } = await db.tokenFor(ownerId);

  const techPhone = nextPhone();
  const techId = await db.signUp(techPhone);
  const invited = await world.ok(owner, "POST", "/v1/invites", {
    businessId,
    phone: techPhone,
    name: "Dani",
  });
  const { token } = (await invited.json()) as { token: string };
  await world.ok((await db.tokenFor(techId)).bearer, "POST", "/v1/invites/join", { token });
  const { bearer: tech } = await db.tokenFor(techId);
  return { businessId, owner, tech, techId, world };
}
type Shop = Awaited<ReturnType<typeof shop>>;

/** An accepted job of Dani's for Maria, who gave her email. */
async function acceptedJob({ businessId, owner, techId, world }: Shop) {
  const [type] = await db.admin<{ id: string }[]>`
    select id from jobs.job_types where business_id = ${businessId} and fields = '[]'::jsonb
     order by sort limit 1`;
  const jobId = randomUUID();
  await world.ok(owner, "POST", "/v1/jobs", {
    id: jobId,
    businessId,
    phone: nextPhone(),
    customerName: "Maria Garcia",
    address: "1 Main St",
    jobTypeId: type?.id,
    customFields: {},
    allowOpenJob: true,
  });
  await db.admin`
    update customers.customers set email = 'maria@example.com'
     where id = (select customer_id from jobs.jobs where id = ${jobId})`;
  await world.ok(owner, "POST", `/v1/jobs/${jobId}/assign`, {
    businessId,
    techId,
    allowOverlap: true,
  });
  return jobId;
}

const moveTo = ({ businessId, tech, world }: Shop, jobId: string, status: string) =>
  world.ok(tech, "POST", `/v1/jobs/${jobId}/status`, { businessId, status });

/** A job closed done; only its receipt is left to send. */
async function closedJob(s: Shop) {
  const jobId = await acceptedJob(s);
  await moveTo(s, jobId, "on_the_way");
  await moveTo(s, jobId, "arrived");
  await db.admin`update platform.outbox set state = 'delivered' where state = 'waiting'`;
  await s.world.ok(s.tech, "POST", `/v1/jobs/${jobId}/close`, {
    businessId: s.businessId,
    result: "done",
    amountCents: 37000,
    parts: [],
    paymentMethod: "cash",
  });
  return jobId;
}

const sendFeedback = (s: Shop) =>
  s.world.ok(s.owner, "POST", `/v1/businesses/${s.businessId}/feedback`, feedback);

/** Uses up the API's day: one real counted email, then its total counter is set to the cap. */
async function fillDay(s: Shop, total = 40) {
  await sendFeedback(s);
  await s.world.app.outbox.deliverDue();
  await db.admin`
    update platform.rate_limit_counters set hits = ${total}
     where name = 'email_total' and ends_at > now()`;
}

/** The hits of a live counter, one per key. */
const hits = async (name: string) =>
  (
    await db.admin<{ hits: number }[]>`
      select hits from platform.rate_limit_counters where name = ${name} and ends_at > now()`
  ).map((row) => row.hits);

const eventOf = async (s: Shop, name: string) => {
  const rows = await db.admin<{ state: string; attempts: number; next_try_at: Date }[]>`
    select state, attempts, next_try_at from platform.outbox
     where business_id = ${s.businessId} and name = ${name} order by created_at desc limit 1`;
  return rows[0];
};

const waitsUntil = (at: Date) => ({ state: "waiting", attempts: 0, next_try_at: at });

/** The API's clock moves and every waiting row is due, as when that time came. */
async function comes(at: Date) {
  vi.setSystemTime(at);
  await db.admin`
    update platform.outbox set next_try_at = now() - interval '1 second' where state = 'waiting'`;
  await db.admin`
    update platform.queue set run_at = now() - interval '1 second'
     where state = 'waiting' and kind = 'messaging.review_request'`;
}

async function receiptSentAt(s: Shop, jobId: string) {
  const path = `/v1/jobs/${jobId}/money?businessId=${s.businessId}`;
  const answer = (await (await s.world.ok(s.owner, "GET", path)).json()) as {
    money: { receiptSentAt: string | null };
  };
  return answer.money.receiptSentAt;
}

describe("a receipt over the daily cap", () => {
  it("Given a full day, when a job is closed, then no receipt is sent, `receiptSentAt` is null and the event waits until one minute past UTC midnight", async () => {
    const world = makeWorld();
    const s = await shop(world);
    await fillDay(s);

    const jobId = await closedJob(s);
    await world.app.outbox.deliverDue();

    expect(world.mails("Your receipt")).toHaveLength(0);
    expect(await receiptSentAt(s, jobId)).toBeNull();
    expect(await eventOf(s, "JobDone")).toEqual(waitsUntil(midnight(1)));
  });

  it("Given that waiting receipt, when the time comes, then it goes out once and `receiptSentAt` is set", async () => {
    const world = makeWorld();
    const s = await shop(world);
    await fillDay(s);
    const jobId = await closedJob(s);
    await world.app.outbox.deliverDue();
    const before = world.mails("Your receipt").length;

    await comes(midnight(1));
    await world.app.outbox.deliverDue();
    await world.app.outbox.deliverDue();

    expect([before, world.mails("Your receipt").length]).toEqual([0, 1]);
    expect(await receiptSentAt(s, jobId)).toEqual(expect.any(String));
    expect((await eventOf(s, "JobDone"))?.state).toBe("delivered");
  });

  it("Given that waiting receipt, when the next day is full too, then it waits one more day", async () => {
    const world = makeWorld();
    const s = await shop(world);
    await fillDay(s);
    await closedJob(s);
    await world.app.outbox.deliverDue();

    // Held out of the way while the next day fills.
    vi.setSystemTime(midnight(1));
    await db.admin`
      update platform.outbox set next_try_at = now() + interval '1 hour' where name = 'JobDone'`;
    await fillDay(s);
    await comes(midnight(1));
    await world.app.outbox.deliverDue();

    expect(world.mails("Your receipt")).toHaveLength(0);
    expect(await eventOf(s, "JobDone")).toEqual(waitsUntil(midnight(2)));
  });

  it("Given a waiting receipt, when the customer is erased before midnight, then nothing is sent", async () => {
    const world = makeWorld();
    const s = await shop(world);
    await fillDay(s);
    const jobId = await closedJob(s);
    await world.app.outbox.deliverDue();
    const [job] = await db.admin`select customer_id from jobs.jobs where id = ${jobId}`;
    await world.ok(s.owner, "POST", `/v1/customers/${job?.customer_id}/erase`, {
      businessId: s.businessId,
    });

    await comes(midnight(1));
    await world.app.outbox.deliverDue();

    expect(world.mails("Your receipt")).toHaveLength(0);
    expect((await eventOf(s, "JobDone"))?.state).toBe("delivered");
  });

  it("Given a provider that is down, when a counted email is tried, then it fails and is tried again as today", async () => {
    const world = makeWorld();
    const s = await shop(world);
    world.provider.down = true;
    await closedJob(s);
    await comes(NOON);

    await world.app.outbox.deliverDue();
    const failed = await eventOf(s, "JobDone");
    world.provider.down = false;
    await comes(NOON);
    await world.app.outbox.deliverDue();

    expect(failed).toMatchObject({ state: "waiting", attempts: expect.any(Number) });
    expect(failed?.attempts).toBeGreaterThan(0);
    expect(world.mails("Your receipt")).toHaveLength(1);
    // Both tries were one email of the day.
    expect(await hits("email_total")).toEqual([1]);
    expect(await hits("email_per_business")).toEqual([1]);
  });
});

// B333. Spec: agent-os/specs/2026-12-23-1332-estimate-approve-page (Limits)
describe("an estimate over the daily cap", () => {
  /** Olive sends a $370 estimate for a new job of Maria's. */
  async function sendEstimate(s: Shop) {
    const jobId = await acceptedJob(s);
    await db.admin`update platform.outbox set state = 'delivered' where state = 'waiting'`;
    const made = await s.world.ok(s.owner, "POST", `/v1/jobs/${jobId}/estimates`, {
      businessId: s.businessId,
      lines: [{ text: "Rekey", quantity: 1, unitCents: 37000 }],
    });
    const { estimate } = (await made.json()) as { estimate: { id: string } };
    await s.world.ok(s.owner, "POST", `/v1/estimates/${estimate.id}/send`, {
      businessId: s.businessId,
    });
    await s.world.app.outbox.deliverDue();
    return estimate.id;
  }
  const estimateMails = (world: World) => world.mails("Your estimate from").length;

  it("Given 30 counted emails today over all businesses, when an estimate is sent, then its email goes out; at 40 it waits until one minute past UTC midnight and then goes out once, if still open", async () => {
    const world = makeWorld();
    const s = await shop(world);
    await fillDay(s, 30);
    await sendEstimate(s);
    const atThirty = estimateMails(world);
    await fillDay(s, 40);

    await sendEstimate(s);
    const atForty = estimateMails(world);
    const waiting = await eventOf(s, "EstimateSent");
    await comes(midnight(1));
    await world.app.outbox.deliverDue();
    await world.app.outbox.deliverDue();

    expect([atThirty, atForty, estimateMails(world)]).toEqual([1, 1, 2]);
    expect(waiting).toEqual(waitsUntil(midnight(1)));
    expect((await eventOf(s, "EstimateSent"))?.state).toBe("delivered");
  });

  it("Given that waiting estimate, when it is declined by hand before midnight, then nothing is sent", async () => {
    const world = makeWorld();
    const s = await shop(world);
    await fillDay(s);
    const estimateId = await sendEstimate(s);
    const waiting = await eventOf(s, "EstimateSent");
    await world.ok(s.owner, "POST", `/v1/estimates/${estimateId}/decide`, {
      businessId: s.businessId,
      decision: "declined",
      how: "phone",
      totalCents: 37000,
    });

    await comes(midnight(1));
    await world.app.outbox.deliverDue();

    expect(waiting).toEqual(waitsUntil(midnight(1)));
    expect(estimateMails(world)).toBe(0);
    expect((await eventOf(s, "EstimateSent"))?.state).toBe("delivered");
  });
});

// B532. Spec: agent-os/specs/2026-12-23-2155-estimate-email-failed
describe("a resent estimate over the daily cap", () => {
  it("Given an email that waits for tomorrow, when the email is corrected and it is resent, then only the new address gets one email", async () => {
    const world = makeWorld();
    const s = await shop(world);
    await fillDay(s);
    const jobId = await acceptedJob(s);
    const made = await world.ok(s.owner, "POST", `/v1/jobs/${jobId}/estimates`, {
      businessId: s.businessId,
      lines: [{ text: "Rekey", quantity: 1, unitCents: 37000 }],
    });
    const { estimate } = (await made.json()) as { estimate: { id: string } };
    const body = { businessId: s.businessId };
    await world.ok(s.owner, "POST", `/v1/estimates/${estimate.id}/send`, body);
    const waiting = await eventOf(s, "EstimateSent");
    await db.admin`
      update customers.customers set email = 'maria.garcia@example.com'
       where id = (select customer_id from jobs.jobs where id = ${jobId})`;

    await world.ok(s.owner, "POST", `/v1/estimates/${estimate.id}/resend`, body);
    const today = world.mails("Your estimate from").length;
    await comes(midnight(1));
    await world.app.outbox.deliverDue();
    await world.app.outbox.deliverDue();

    expect(waiting).toEqual(waitsUntil(midnight(1)));
    expect(today).toBe(0);
    expect(world.mails("Your estimate from").map((mail) => mail.to)).toEqual([
      "maria.garcia@example.com",
    ]);
  });
});

describe("a review request over the daily cap", () => {
  const item = async (s: Shop) => {
    const rows = await db.admin<{ state: string; tries: number; run_at: Date }[]>`
      select state, tries, run_at from platform.queue
       where business_id = ${s.businessId} and kind = 'messaging.review_request'`;
    return rows[0];
  };

  /** Moves the close back, so the review request is due. */
  async function closedHoursAgo(jobId: string, hours: number) {
    await db.admin.begin(async (tx) => {
      // The closed-money lock refuses a new closed_at, so triggers are off for this one change.
      await tx`set local session_replication_role = replica`;
      await tx`
        update jobs.jobs set closed_at = now() - make_interval(hours => ${hours})
         where id = ${jobId}`;
    });
    await db.admin`
      update platform.queue set run_at = now() - interval '1 second'
       where kind = 'messaging.review_request' and payload ->> 'jobId' = ${jobId}`;
  }

  it("Given a full day, when a review request is due, then it waits, and it is skipped if the close is then over 24 hours ago", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const jobId = await closedJob(s);
    await fillDay(s, 30);

    await closedHoursAgo(jobId, 3);
    await world.app.queue.runDue();
    const waiting = await item(s);
    await comes(midnight(1));
    await closedHoursAgo(jobId, 25);
    await world.app.queue.runDue();

    expect(waiting).toEqual({ state: "waiting", tries: 0, run_at: midnight(1) });
    expect(world.mails("How did")).toHaveLength(0);
    expect((await item(s))?.state).toBe("done");
  });

  it("Given a review request that waited, when the close is then under 24 hours ago, then it goes out once", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const jobId = await closedJob(s);
    await fillDay(s, 30);
    await closedHoursAgo(jobId, 3);
    await world.app.queue.runDue();
    const before = world.mails("How did").length;

    await comes(midnight(1));
    await world.app.queue.runDue();

    expect([before, world.mails("How did").length]).toEqual([0, 1]);
    expect((await item(s))?.state).toBe("done");
  });
});

describe("on the way and feedback over the daily cap", () => {
  it("Given a full day, when a tech goes on the way, then no email is sent then or later, the log says `daily_cap` and the event is done", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const jobId = await acceptedJob(s);
    await fillDay(s, 30);

    await moveTo(s, jobId, "on_the_way");
    await world.app.outbox.deliverDue();
    const event = await eventOf(s, "JobMovedOnTheWay");
    await comes(midnight(1));
    await world.app.outbox.deliverDue();

    expect(event?.state).toBe("delivered");
    expect(world.mails("Dani from Lock Pros is on the way")).toHaveLength(0);
    expect(world.lines).toContainEqual(
      expect.objectContaining({ message: "on the way email skipped", reason: "daily_cap", jobId }),
    );
  });

  it("Given a full day, when feedback is sent, then it is saved and its email waits", async () => {
    const world = makeWorld();
    const s = await shop(world);
    await fillDay(s, 30);
    const before = world.mails("").length;

    const answer = await sendFeedback(s);
    await world.app.outbox.deliverDue();
    const heldBack = world.mails("").length - before;
    const event = await eventOf(s, "FeedbackSent");
    await comes(midnight(1));
    await world.app.outbox.deliverDue();

    const { feedback: saved } = (await answer.json()) as { feedback: { id: string } };
    const rows = await db.admin`select text from support.feedback where id = ${saved.id}`;
    expect(answer.status).toBe(201);
    expect(rows).toEqual([{ text: feedback.text }]);
    expect(heldBack).toBe(0);
    expect(event).toEqual(waitsUntil(midnight(1)));
    expect(world.mails("").length - before).toBe(1);
  });
});
