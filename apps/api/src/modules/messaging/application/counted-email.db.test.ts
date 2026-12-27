// Spec: agent-os/specs/2026-12-25-2350-paid-features/b684.md (Emails with a real database)
import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Caller } from "../../../platform/http";
import { createLogger } from "../../../platform/logger";
import { createMemoryRateLimits } from "../../../platform/rate-limit";
import { queueReceipt, startTestDb, type TestDb } from "../../../platform/testing";

type AppOptions = NonNullable<Parameters<TestDb["app"]>[0]>;
type EmailSender = NonNullable<AppOptions["email"]>;
type EmailMessage = Parameters<EmailSender["send"]>[0];

/** Keeps the sent emails (this layer can't import the fakes of integrations/). */
function keepEmails() {
  const sent: EmailMessage[] = [];
  const send = async (message: EmailMessage) => {
    sent.push(structuredClone(message));
    return { providerMessageId: `fake-${sent.length}` };
  };
  return { sent, send };
}

let db: TestDb;

beforeAll(async () => {
  db = await startTestDb();
}, 120_000);

// The workers claim any business's due row: start empty.
beforeEach(async () => {
  await db.admin`update platform.outbox set state = 'delivered' where state = 'waiting'`;
  await db.admin`update platform.queue set state = 'done', done_at = now() where state = 'waiting'`;
});

afterEach(async () => {
  vi.useRealTimers();
  await db.admin`update billing.features set paused_since = null where key = 'emails'`;
  await db.admin`grant execute on function billing.take(uuid, text, text, integer) to jovi_api`;
});

afterAll(async () => {
  await db?.stop();
});

const pause = () => db.admin`update billing.features set paused_since = now() where key = 'emails'`;
const unpause = () =>
  db.admin`update billing.features set paused_since = null where key = 'emails'`;

let phoneCount = 0;
const nextPhone = () => `+1512564${String(1000 + phoneCount++).padStart(4, "0")}`;

function makeWorld() {
  const email = keepEmails();
  const lines: Record<string, unknown>[] = [];
  const provider = { down: false, tries: 0 };
  const rateLimits = createMemoryRateLimits();
  const app = db.app({
    email: {
      send: async (message: EmailMessage) => {
        provider.tries++;
        if (provider.down)
          throw Object.assign(new Error("provider down"), { reason: "unavailable" });
        return email.send(message);
      },
    },
    rateLimits,
    supportEmail: "support@jovi.test",
    logger: createLogger("debug", {}, (line) => lines.push(JSON.parse(line))),
  });
  const mails = (subject: string) => email.sent.filter((m) => m.subject.startsWith(subject));
  const ok = async (bearer: string, method: string, path: string, body?: unknown) => {
    const response = await app.request(path, {
      method,
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${bearer}`,
        "idempotency-key": randomUUID(),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    expect(response.status, await response.clone().text()).toBeLessThan(300);
    return response;
  };
  /** Every waiting event and queue item is due now, and runs. */
  const run = async () => {
    await db.admin`
      update platform.outbox set next_try_at = now() - interval '1 second' where state = 'waiting'`;
    await app.outbox.deliverDue();
    await db.admin`
      update platform.queue set run_at = now() - interval '1 second' where state = 'waiting'`;
    await app.queue.runDue();
  };
  return { app, email, lines, mails, ok, run, provider, rateLimits };
}
type World = ReturnType<typeof makeWorld>;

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

/** An accepted job of Dani's for Maria; `customerEmail` null: she gave none. */
async function acceptedJob(s: Shop, customerEmail: string | null = "maria@example.com") {
  const { businessId, owner, techId, world } = s;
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
    update customers.customers set email = ${customerEmail}
     where id = (select customer_id from jobs.jobs where id = ${jobId})`;
  await world.ok(owner, "POST", `/v1/jobs/${jobId}/assign`, {
    businessId,
    techId,
    allowOverlap: true,
  });
  return jobId;
}

const moveTo = (s: Shop, jobId: string, status: string) =>
  s.world.ok(s.tech, "POST", `/v1/jobs/${jobId}/status`, { businessId: s.businessId, status });

/** A job closed done; no email of it is waiting, and no receipt was asked. */
async function doneJob(s: Shop) {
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
  await db.admin`
    update platform.queue set state = 'done', done_at = now() where state = 'waiting'`;
  return jobId;
}

const askReceipt = (s: Shop, jobId: string) =>
  s.world.ok(s.owner, "POST", `/v1/jobs/${jobId}/send-receipt`, { businessId: s.businessId });

async function sendEstimate(s: Shop) {
  const jobId = await acceptedJob(s);
  const made = await s.world.ok(s.owner, "POST", `/v1/jobs/${jobId}/estimates`, {
    businessId: s.businessId,
    lines: [{ text: "Rekey", quantity: 1, unitCents: 37000 }],
  });
  const { estimate } = (await made.json()) as { estimate: { id: string } };
  await s.world.ok(s.owner, "POST", `/v1/estimates/${estimate.id}/send`, {
    businessId: s.businessId,
  });
}

async function sendInvoice(s: Shop) {
  const jobId = await acceptedJob(s);
  const made = await s.world.ok(s.owner, "POST", `/v1/jobs/${jobId}/invoices`, {
    businessId: s.businessId,
    lines: [{ text: "Rekey", quantity: 1, unitCents: 9000 }],
    taxBasisPoints: 825,
  });
  const { invoice } = (await made.json()) as { invoice: { id: string } };
  await s.world.ok(s.owner, "POST", `/v1/invoices/${invoice.id}/send`, {
    businessId: s.businessId,
  });
}

/** Emails counted this month, of one business or of all. */
async function counted(businessId?: string) {
  const [row] = await db.admin<{ n: number }[]>`
    select coalesce(sum(used), 0)::int as n from billing.usage
     where feature = 'emails'
       and (${businessId ?? null}::uuid is null or business_id = ${businessId ?? null}::uuid)`;
  return row?.n ?? 0;
}

async function jobOf(s: Shop, jobId: string) {
  const path = `/v1/jobs/${jobId}?businessId=${s.businessId}`;
  const answer = await s.world.ok(s.owner, "GET", path);
  return ((await answer.json()) as { job: Record<string, unknown> }).job;
}

async function statusOf(jobId: string) {
  const [row] = await db.admin<{ status: string }[]>`
    select status from jobs.jobs where id = ${jobId}`;
  return row?.status;
}

describe("customer emails are counted (B684)", () => {
  it("Given a receipt, an invoice, an estimate, an on the way email and a review request, when each is sent, then the business's month has 5 emails", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const jobId = await acceptedJob(s);
    await moveTo(s, jobId, "on_the_way");
    await world.app.outbox.deliverDue();
    await moveTo(s, jobId, "arrived");
    await s.world.ok(s.tech, "POST", `/v1/jobs/${jobId}/close`, {
      businessId: s.businessId,
      result: "done",
      amountCents: 37000,
      parts: [],
      paymentMethod: "cash",
    });
    await queueReceipt(db.admin, jobId);
    await world.run();

    await sendEstimate(s);
    await sendInvoice(s);
    await world.run();

    expect(world.email.sent.filter((m) => m.to === "maria@example.com")).toHaveLength(5);
    expect(await counted(s.businessId)).toBe(5);
  }, 60_000);

  it("Given the provider was down on the first try, when the outbox sends it again, then one is counted", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const jobId = await doneJob(s);
    await askReceipt(s, jobId);
    world.provider.down = true;
    await world.run();
    world.provider.down = false;

    await world.run();

    expect(world.mails("Your receipt")).toHaveLength(1);
    expect(await counted(s.businessId)).toBe(1);
  }, 60_000);

  it("Given an email over the daily limit, when it waits, then nothing is counted until the day it goes", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const jobId = await doneJob(s);
    const day = new Date().toISOString().slice(0, 10);
    for (let n = 0; n < 40; n++)
      await world.rateLimits.take([
        { name: "email_total", key: day, limit: 40, windowMs: 86_400_000 },
      ]);
    await askReceipt(s, jobId);
    await world.run();
    const whileWaiting = [world.mails("Your receipt").length, await counted(s.businessId)];
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(Date.now() + 86_400_000);

    await world.run();

    expect(whileWaiting).toEqual([0, 0]);
    expect([world.mails("Your receipt").length, await counted(s.businessId)]).toEqual([1, 1]);
  }, 60_000);

  it("Given an email that is skipped (no postal address, unsubscribed, no email), when the event is delivered, then nothing is counted", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const onTheWay = async (of: Shop, customerEmail?: string | null) => {
      const jobId = await acceptedJob(of, customerEmail);
      await moveTo(of, jobId, "on_the_way");
      await world.run();
    };
    // One that goes, so the count is known to work, and it gives the unsubscribe link.
    await onTheWay(s);
    const link = world.email.sent.at(-1)?.unsubscribeUrl ?? "";
    const gone = await world.app.request(new URL(link).pathname, { method: "POST" });
    expect(gone.status).toBeLessThan(400);
    const noAddress = await shop(world);
    await db.admin`
      update identity.businesses set address_street = null, address_city = null,
             address_region = null, address_postal_code = null, address_country = null
       where id = ${noAddress.businessId}`;

    await onTheWay(s);
    await onTheWay(s, null);
    await onTheWay(noAddress);

    expect(world.mails("Dani from")).toHaveLength(1);
    expect([await counted(s.businessId), await counted(noAddress.businessId)]).toEqual([1, 0]);
  }, 60_000);

  it("Given a receipt the owner sends again, when it goes out, then it is counted again", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const jobId = await doneJob(s);
    await askReceipt(s, jobId);
    await world.run();

    await askReceipt(s, jobId);
    await world.run();

    expect(world.mails("Your receipt")).toHaveLength(2);
    expect(await counted(s.businessId)).toBe(2);
  }, 60_000);

  it("Given emails are paused, when a job moves on the way, then the move is saved, no email goes now or later, and the job says the customer was not told, the log says `paused`", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const jobId = await acceptedJob(s);
    await pause();

    await moveTo(s, jobId, "on_the_way");
    await world.run();
    await unpause();
    await world.run();

    expect(await statusOf(jobId)).toBe("on_the_way");
    expect(world.mails("Dani from")).toHaveLength(0);
    expect((await jobOf(s, jobId)).customerNotTold).toBe(true);
    expect(await counted(s.businessId)).toBe(0);
    expect(world.lines).toContainEqual(
      expect.objectContaining({ message: "on the way email skipped", reason: "paused", jobId }),
    );
  }, 60_000);

  it("Given emails are paused, when a receipt is asked, then its job shows that it waits; turned back on, the next try sends it and counts one", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const jobId = await doneJob(s);
    await pause();
    await askReceipt(s, jobId);
    await world.run();
    const waiting = await jobOf(s, jobId);
    const triedWhilePaused = world.provider.tries;
    await unpause();

    await world.run();

    expect(triedWhilePaused).toBe(0);
    expect(waiting.receiptWaitsUntil).toEqual(expect.stringMatching(/T00:01:00\.000Z$/));
    expect(world.mails("Your receipt")).toHaveLength(1);
    expect(await counted(s.businessId)).toBe(1);
  }, 60_000);

  it("Given the check fails, when a job moves on the way, then the move is saved and the customer gets the email", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const jobId = await acceptedJob(s);
    await db.admin`
      revoke execute on function billing.take(uuid, text, text, integer) from jovi_api`;

    await moveTo(s, jobId, "on_the_way");
    await world.run();

    expect(await statusOf(jobId)).toBe("on_the_way");
    expect(world.mails("Dani from")).toHaveLength(1);
    expect(world.lines.filter((l) => l.message === "customer email not counted")).toHaveLength(1);
  }, 60_000);

  it('Given a login code, an invite, a feedback email and "your email was changed", when each is sent, then no business has an email counted', async () => {
    const world = makeWorld();
    const s = await shop(world);
    const login = makeLoginWorld();
    const before = await counted();

    const sam = await login.person("sam-old@example.com");
    await login.send(
      "POST",
      "/v1/me/email",
      { newEmail: "sam-new@example.com", currentPassword: PASSWORD },
      sam.token,
    );
    const changed = await login.send(
      "POST",
      "/v1/me/email/confirm",
      { newEmail: "sam-new@example.com", code: login.lastCode("sam-new@example.com") },
      sam.token,
    );
    expect(changed.status).toBe(200);
    await s.world.ok(s.owner, "POST", "/v1/invites", {
      businessId: s.businessId,
      channel: "email",
      email: "newtech@example.com",
      name: "Ann",
    });
    await s.world.ok(s.owner, "POST", `/v1/businesses/${s.businessId}/feedback`, {
      text: "The close button is hard to find",
      screen: "me/help",
      appVersion: "1.4.0+52",
      device: "iPhone 15, iOS 18.2",
    });
    await world.run();
    const afterNotCustomers = await counted();
    // One customer email, so the count is known to work.
    await askReceipt(s, await doneJob(s));
    await world.run();

    expect(world.email.sent.map((m) => m.to)).toEqual(
      expect.arrayContaining(["newtech@example.com", "support@jovi.test"]),
    );
    expect(login.email.sent.filter((m) => m.to === "sam-old@example.com").length).toBeGreaterThan(
      1,
    );
    expect(afterNotCustomers).toBe(before);
    expect(await counted()).toBe(before + 1);
  }, 60_000);

  it("Given emails are paused, when a login code is asked, then it is sent", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const jobId = await doneJob(s);
    const login = makeLoginWorld();
    await pause();

    const asked = await login.send("POST", "/auth/sign-up/codes", { email: "kim@example.com" });
    await askReceipt(s, jobId);
    await world.run();

    expect(asked.status).toBeLessThan(300);
    expect(login.lastCode("kim@example.com")).toMatch(/^\d{6}$/);
    expect(world.mails("Your receipt")).toHaveLength(0);
  }, 60_000);
});

const PASSWORD = "blue-van-keys-42";

/** An app whose sign up works: the fake session minter writes its sessions in the database. */
function makeLoginWorld() {
  const email = keepEmails();
  const tokens = new Map<string, Caller>();
  const notUsed = async () => {
    throw new Error("not used in this test");
  };
  const sessionMinter: NonNullable<AppOptions["sessionMinter"]> = {
    ensurePhoneUser: notUsed,
    removeUser: notUsed,
    refresh: notUsed,
    logOut: notUsed,
    ensureEmailUser: async () => {
      const id = randomUUID();
      await db.admin`insert into auth.users (id) values (${id})`;
      return id;
    },
    mint: async (userId) => {
      const pair = {
        accessToken: `fake-access-${randomUUID()}`,
        refreshToken: `fake-refresh-${randomUUID()}`,
        expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
      };
      const sessionId = randomUUID();
      await db.admin`insert into auth.sessions (id, user_id) values (${sessionId}, ${userId})`;
      await db.admin`
        insert into auth.refresh_tokens (token, user_id, session_id)
        values (${pair.refreshToken}, ${userId}, ${sessionId})`;
      tokens.set(pair.accessToken, { userId, businesses: {}, sessionId });
      return pair;
    },
  };
  const app = db.app({
    email,
    sessionMinter,
    leakedPasswords: { isLeaked: async () => false },
    verifyToken: async (token) => {
      const caller = tokens.get(token);
      if (!caller) throw new Error("unknown test bearer");
      return caller;
    },
  });
  const send = (method: string, path: string, body: unknown, token?: string) =>
    app.request(path, {
      method,
      headers: {
        "content-type": "application/json",
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(body),
    });
  const lastCode = (to: string) =>
    email.sent
      .filter((m) => m.to === to)
      .at(-1)
      ?.text.match(/\b(\d{6})\b/)?.[1] ?? "no code";
  const person = async (address: string) => {
    await send("POST", "/auth/sign-up/codes", { email: address });
    const answer = await send("POST", "/auth/sign-up", {
      email: address,
      code: lastCode(address),
      password: PASSWORD,
      name: "Sam",
    });
    expect(answer.status, await answer.clone().text()).toBe(201);
    const { session } = (await answer.json()) as { session: { accessToken: string } };
    return { token: session.accessToken };
  };
  return { email, send, lastCode, person };
}
