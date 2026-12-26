// Spec: agent-os/specs/2026-12-26-0845-owner-sends-receipt (acceptance "API"), B717. Runs with
// `pnpm test:db`. The SQL rules are in supabase/tests/owner_sends_receipt.sql.
import { randomUUID } from "node:crypto";
import { type ApiError, type JobDetail, type Receipt, receiptView } from "@jovi/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createFakeEmailSender,
  type EmailSender,
  EmailSendFailed,
} from "../../../../integrations/email";
import { startTestDb, type TestDb } from "../../../../platform/testing";

let db: TestDb;

beforeAll(async () => {
  db = await startTestDb();
}, 120_000);

afterAll(async () => {
  await db?.stop();
});

let phoneCount = 0;
const nextPhone = () => `+1512571${String(2600 + phoneCount++).padStart(4, "0")}`;

type App = ReturnType<TestDb["app"]>;

const send = (
  app: App,
  bearer: string,
  method: string,
  path: string,
  body?: unknown,
  key: string = randomUUID(),
) =>
  app.request(path, {
    method,
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${bearer}`,
      "idempotency-key": key,
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

/** Lock Pros with a postal address, and its owner. */
async function lockPros(app: App) {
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
       set address_street = '412 7th St', address_city = 'Austin', address_region = 'TX',
           address_postal_code = '78701', address_country = 'US'
     where id = ${businessId}`;
  return { businessId, ownerId, owner: (await db.tokenFor(ownerId)).bearer };
}

/** A job the owner does alone, up to arrived. */
async function arrivedJob(app: App, email: string | null = "maria@example.com") {
  const business = await lockPros(app);
  const { businessId, ownerId, owner } = business;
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
      phone: "+15125712699",
      customerName: "Maria Garcia",
      ...(email ? { customerEmail: email } : {}),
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
    techId: ownerId,
    allowOverlap: true,
  });
  expect(assigned.status, await assigned.clone().text()).toBe(200);
  for (const status of ["on_the_way", "arrived"]) {
    const moved = await send(app, owner, "POST", `/v1/jobs/${jobId}/status`, {
      businessId,
      status,
    });
    expect(moved.status, await moved.clone().text()).toBe(200);
  }
  return { ...business, jobId };
}

async function doneJob(app: App, email?: string | null) {
  const s = await arrivedJob(app, email);
  const closed = await send(app, s.owner, "POST", `/v1/jobs/${s.jobId}/close`, {
    businessId: s.businessId,
    result: "done",
    amountCents: 37000,
    parts: [],
    paymentMethod: "cash",
  });
  expect(closed.status, await closed.clone().text()).toBe(200);
  await app.outbox.deliverDue();
  return s;
}

type World = { businessId: string; jobId: string; owner: string };

const sendReceipt = (app: App, s: World, body: object = {}, key?: string) =>
  send(
    app,
    s.owner,
    "POST",
    `/v1/jobs/${s.jobId}/send-receipt`,
    { businessId: s.businessId, ...body },
    key,
  );

const receiptOf = async (response: Response) =>
  ((await response.clone().json()) as { receipt: Receipt }).receipt;

const refusalOf = async (response: Response) => [
  response.status,
  ((await response.clone().json()) as ApiError).error.code,
];

const detailOf = async (app: App, s: World) => {
  const response = await send(
    app,
    s.owner,
    "GET",
    `/v1/jobs/${s.jobId}?businessId=${s.businessId}`,
  );
  expect(response.status, await response.clone().text()).toBe(200);
  return ((await response.json()) as { job: JobDetail }).job;
};

/** The app and the receipts it sent. */
function withEmail() {
  const email = createFakeEmailSender();
  const app = db.app({ email } as Parameters<TestDb["app"]>[0]);
  const receipts = () => email.sent.filter((one) => one.subject.startsWith("Your receipt"));
  return { app, receipts };
}

describe("POST /v1/jobs/{jobId}/send-receipt (B717)", () => {
  it("Given a job closed as done with a customer email, then no receipt goes out; when the owner sends it, then the answer is 200 with the receipt sent, and the customer gets one email", async () => {
    const { app, receipts } = withEmail();
    const s = await doneJob(app);
    expect(receipts()).toEqual([]);
    expect((await detailOf(app, s)).receipt).toEqual({
      to: "maria@example.com",
      invoiced: false,
      askedAt: null,
      sentAt: null,
    });

    const response = await sendReceipt(app, s);

    expect(response.status, await response.clone().text()).toBe(200);
    expect(await receiptOf(response)).toEqual({
      to: "maria@example.com",
      invoiced: false,
      askedAt: expect.any(String),
      sentAt: expect.any(String),
    });
    expect(receipts()).toHaveLength(1);
    expect(receipts()[0]).toMatchObject({ to: "maria@example.com", senderName: "Lock Pros" });
    expect((await detailOf(app, s)).receipt?.sentAt).toEqual(expect.any(String));
  });

  it("Given the same Idempotency-Key twice, then one email goes out; given a new key after it was sent, then a second one goes out", async () => {
    const { app, receipts } = withEmail();
    const s = await doneJob(app);
    const key = randomUUID();

    const first = await sendReceipt(app, s, {}, key);
    const again = await sendReceipt(app, s, {}, key);
    const afterTwo = receipts().length;
    const fresh = await sendReceipt(app, s);

    expect([first.status, again.status, fresh.status]).toEqual([200, 200, 200]);
    expect(afterTwo).toBe(1);
    expect(receipts()).toHaveLength(2);
    expect(new Set(receipts().map((one) => one.idempotencyKey)).size).toBe(2);
  });

  it("Given customerEmail, then it is saved on the customer and the receipt goes there", async () => {
    const { app, receipts } = withEmail();
    const s = await doneJob(app, null);

    const response = await sendReceipt(app, s, { customerEmail: "new@example.com" });

    expect((await receiptOf(response)).to).toBe("new@example.com");
    expect(receipts().map((one) => one.to)).toEqual(["new@example.com"]);
    expect((await detailOf(app, s)).receipt?.to).toBe("new@example.com");
  });

  it("Given a saved email, when another is given, then it replaces it; a refused send saves nothing; the new link opens and the old one doesn't", async () => {
    const { app, receipts } = withEmail();
    const s = await doneJob(app);
    await sendReceipt(app, s);
    await sendReceipt(app, s, { customerEmail: "right@example.com" });
    const links = receipts().map(
      (one) => new URL(/https?:\S+\/r\/\S+/.exec(one.text)?.[0] ?? "").pathname,
    );
    const pages = [];
    for (const link of links) pages.push((await app.request(link)).status);
    await db.admin`
      update identity.businesses set address_street = null, address_unit = null, address_city = null,
             address_region = null, address_postal_code = null, address_country = null
       where id = ${s.businessId}`;

    const refused = await sendReceipt(app, s, { customerEmail: "lost@example.com" });

    expect(receipts().map((one) => one.to)).toEqual(["maria@example.com", "right@example.com"]);
    expect(pages).toEqual([410, 200]);
    expect(refused.status).toBe(422);
    expect((await detailOf(app, s)).receipt?.to).toBe("right@example.com");
  });

  it("Given a sent receipt, then no saved answer of the API holds the address, so it is gone once the customer is erased", async () => {
    const { app } = withEmail();
    const s = await doneJob(app);
    expect((await sendReceipt(app, s, { customerEmail: "erase-me@example.com" })).status).toBe(200);

    const [kept] = await db.admin<{ n: number; answers: string }[]>`
      select count(*)::int as n, string_agg(answer::text, ' ') as answers
        from platform.idempotency_keys where business_id = ${s.businessId} and answer::text like ${`%${s.jobId}%`}`;

    expect(kept?.n).toBeGreaterThan(0);
    expect(kept?.answers).not.toContain("erase-me@example.com");
  });

  it("Given a job that is not done, one with an emailed invoice, no customer email or no business address, then each refusal has its own status and code, and nothing goes out", async () => {
    const { app, receipts } = withEmail();
    const open = await arrivedJob(app);
    const noEmail = await doneJob(app, null);
    const noAddress = await doneJob(app);
    await db.admin`
      update identity.businesses set address_street = null, address_unit = null, address_city = null,
             address_region = null, address_postal_code = null, address_country = null
       where id = ${noAddress.businessId}`;
    const invoiced = await doneJob(app);
    const made = await send(app, invoiced.owner, "POST", `/v1/jobs/${invoiced.jobId}/invoices`, {
      id: randomUUID(),
      businessId: invoiced.businessId,
    });
    expect(made.status, await made.clone().text()).toBe(201);
    const { invoice } = (await made.json()) as { invoice: { id: string } };
    const emailed = await send(app, invoiced.owner, "POST", `/v1/invoices/${invoice.id}/send`, {
      businessId: invoiced.businessId,
    });
    expect(emailed.status, await emailed.clone().text()).toBe(200);

    const answers = [];
    for (const s of [open, invoiced, noEmail, noAddress]) {
      answers.push(await refusalOf(await sendReceipt(app, s)));
    }

    expect(answers).toEqual([
      [409, "illegal_status_change"],
      [409, "job_invoiced"],
      [422, "no_customer_email"],
      [422, "no_business_address"],
    ]);
    expect(receipts()).toEqual([]);
    expect((await detailOf(app, open)).receipt).toBeNull();
  }, 30_000);

  it("Given a sixth send for a job in an hour, then the answer is 429, nothing goes out, and the ask and the typed email are undone", async () => {
    const { app, receipts } = withEmail();
    const s = await doneJob(app);
    for (let sent = 0; sent < 5; sent += 1) {
      expect((await sendReceipt(app, s)).status).toBe(200);
    }
    const before = (await detailOf(app, s)).receipt;

    const sixth = await sendReceipt(app, s, { customerEmail: "sixth@example.com" });

    expect(await refusalOf(sixth)).toEqual([429, "rate_limited"]);
    expect(receipts()).toHaveLength(5);
    expect((await detailOf(app, s)).receipt).toEqual(before);
    expect(before?.to).toBe("maria@example.com");
  });

  // The day is written twice: NO_OUTCOME_MS in receiptView, and messaging.ask_receipt.
  it("Given an ask with no outcome, then the button is back at the same moment the API takes a new ask", async () => {
    const { app } = withEmail();
    const s = await doneJob(app);
    const askedAgo = async (minutes: number) => {
      await db.admin`
        insert into messaging.receipt_sends (business_id, job_id, asked_at)
        values (${s.businessId}, ${s.jobId}, now() - make_interval(mins => ${minutes}))
        on conflict (business_id, job_id) do update
          set asked_at = excluded.asked_at, sent_at = null, waits_until = null, failed_at = null`;
      const view = receiptView(
        await detailOf(app, s),
        ["job.change_amount_after_close"],
        new Date(),
      );
      const [mark] = await db.admin<{ at: Date }[]>`
        select asked_at as at from messaging.receipt_sends where job_id = ${s.jobId}`;
      expect((await sendReceipt(app, s)).status).toBe(200);
      const [now] = await db.admin<{ at: Date }[]>`
        select asked_at as at from messaging.receipt_sends where job_id = ${s.jobId}`;
      return [view?.state, now?.at.getTime() !== mark?.at.getTime()];
    };

    expect(await askedAgo(24 * 60 - 5)).toEqual(["onItsWay", false]);
    expect(await askedAgo(24 * 60 + 5)).toEqual(["never", true]);
  });

  it("Given a tech, then 403 permission_denied; given the owner of business B, then 404; nothing goes out", async () => {
    const { app, receipts } = withEmail();
    const s = await doneJob(app);
    const phone = nextPhone();
    const daniId = await db.signUp(phone);
    const invite = await send(app, s.owner, "POST", "/v1/invites", {
      businessId: s.businessId,
      phone,
      name: "Dani",
    });
    const { token } = (await invite.json()) as { token: string };
    const first = await db.tokenFor(daniId);
    const joined = await send(app, first.bearer, "POST", "/v1/invites/join", { token });
    expect(joined.status).toBe(200);
    const dani = (await db.tokenFor(daniId)).bearer;
    const other = await lockPros(app);

    const byTech = await sendReceipt(app, { ...s, owner: dani });
    const byOther = await sendReceipt(app, { ...s, owner: other.owner });
    const throughB = await sendReceipt(app, { ...other, jobId: s.jobId });

    expect(await refusalOf(byTech)).toEqual([403, "permission_denied"]);
    expect(await refusalOf(byOther)).toEqual([404, "not_found"]);
    expect(await refusalOf(throughB)).toEqual([404, "not_found"]);
    expect(receipts()).toEqual([]);
  });

  it("Given a receipt asked for while the provider is down, whose email was removed before it ran again, then it is marked failed", async () => {
    const down: EmailSender = {
      send: async () => {
        throw new EmailSendFailed("unavailable", 503);
      },
    };
    const broken = db.app({ email: down } as Parameters<TestDb["app"]>[0]);
    const s = await doneJob(broken);
    const asked = await sendReceipt(broken, s);
    expect(asked.status).toBe(200);
    expect((await receiptOf(asked)).sentAt).toBeNull();
    const secondPress = await sendReceipt(broken, s);
    const [rows] = await db.admin<{ n: number }[]>`
      select count(*)::int as n from platform.outbox
       where name = 'JobDone' and payload ->> 'jobId' = ${s.jobId}`;
    expect([secondPress.status, rows?.n]).toEqual([200, 1]);
    await db.admin`update customers.customers set email = null where business_id = ${s.businessId}`;
    await db.admin`
      update platform.outbox set next_try_at = now() - interval '1 second'
       where name = 'JobDone' and payload ->> 'jobId' = ${s.jobId}`;
    const { app, receipts } = withEmail();

    await app.outbox.deliverDue();

    const job = await detailOf(app, s);
    expect(job.receiptFailedAt).toEqual(expect.any(String));
    expect(job.receipt).toMatchObject({ to: null, sentAt: null });
    expect(receipts()).toEqual([]);
  });
});
