// Spec: agent-os/specs/2026-12-21-1030-past-job-full (B316), "API: getJobMoney" and
// "Permissions" on a real database: jobs are closed and corrected through the real routes, then
// GET /v1/jobs/{jobId}/money reads them back. The function itself is in supabase/tests/job_money.sql.
import { randomUUID } from "node:crypto";
import type { ApiError } from "@jovi/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFakeEmailSender } from "../../../../integrations/email";
import { queueReceipt, startTestDb, type TestDb } from "../../../../platform/testing";

let db: TestDb;

beforeAll(async () => {
  db = await startTestDb();
}, 60_000);

afterAll(async () => {
  await db?.stop();
});

let phoneCount = 0;
const nextPhone = () => `+1512563${String(1000 + phoneCount++).padStart(4, "0")}`;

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
const post = (app: App, bearer: string, path: string, body: unknown, key?: string) =>
  send(app, bearer, "POST", path, body, key);

interface Person {
  userId: string;
  bearer: string;
  app: App;
}

async function person(): Promise<Person> {
  const userId = await db.signUp(nextPhone());
  const { bearer } = await db.tokenFor(userId);
  return { userId, bearer, app: db.app({ db: db.openDb(2) }) };
}

/** Bright Home with its owner and Dani, a tech at 35% who joined by invite. */
async function shop(name = "Bright Home") {
  const owner = await person();
  const businessId = randomUUID();
  const created = await post(owner.app, owner.bearer, "/v1/businesses", {
    id: businessId,
    name,
    timeZone: "America/Chicago",
    tradePack: "locksmith",
  });
  expect(created.status, await created.clone().text()).toBe(201);
  const olive: Person = { ...owner, bearer: (await db.tokenFor(owner.userId)).bearer };
  const tech = await person();
  const [row] = await db.admin`select phone from auth.users where id = ${tech.userId}`;
  const invite = await post(olive.app, olive.bearer, "/v1/invites", {
    businessId,
    phone: `+${row?.phone}`,
    name: "Dani",
    techPercent: 35,
  });
  expect(invite.status, await invite.clone().text()).toBe(201);
  const { token } = (await invite.json()) as { token: string };
  const joined = await post(tech.app, tech.bearer, "/v1/invites/join", { token });
  expect(joined.status, await joined.clone().text()).toBe(200);
  const dani: Person = { ...tech, bearer: (await db.tokenFor(tech.userId)).bearer };
  return { businessId, olive, dani };
}

type Shop = Awaited<ReturnType<typeof shop>>;

/** A job of Dani's walked to arrived. */
async function arrivedJob(s: Shop) {
  const [type] = await db.admin`
    select id, fields from jobs.job_types
     where business_id = ${s.businessId} and deleted_at is null order by sort limit 1`;
  const customFields = Object.fromEntries(
    ((type?.fields ?? []) as { key: string; type: string; required: boolean }[])
      .filter((field) => field.required)
      .map((field) => [field.key, field.type === "number" ? 1 : "x"]),
  );
  const jobId = randomUUID();
  const created = await post(s.olive.app, s.olive.bearer, "/v1/jobs", {
    id: jobId,
    businessId: s.businessId,
    phone: nextPhone(),
    customerName: "Carla",
    address: "1 Main St, Austin",
    jobTypeId: type?.id,
    urgent: true,
    customFields,
  });
  expect(created.status, await created.clone().text()).toBe(201);
  const assigned = await post(s.olive.app, s.olive.bearer, `/v1/jobs/${jobId}/assign`, {
    businessId: s.businessId,
    techId: s.dani.userId,
    allowOverlap: true,
  });
  expect(assigned.status, await assigned.clone().text()).toBe(200);
  for (const status of ["on_the_way", "arrived"]) {
    const moved = await post(s.dani.app, s.dani.bearer, `/v1/jobs/${jobId}/status`, {
      businessId: s.businessId,
      status,
    });
    expect(moved.status, await moved.clone().text()).toBe(200);
  }
  return jobId;
}

interface Close {
  amountCents: number;
  parts?: {
    name: string;
    quantity: number;
    costCents: number;
    paidBy: "tech" | "business";
    customerCents?: number;
  }[];
  serviceFeeCents?: number;
  paymentMethod?: "cash" | "card";
}

/** Dani closes the job done. */
async function doneJob(
  s: Shop,
  { amountCents, parts = [], paymentMethod = "cash", serviceFeeCents }: Close,
) {
  const jobId = await arrivedJob(s);
  const closed = await post(
    s.dani.app,
    s.dani.bearer,
    `/v1/jobs/${jobId}/close`,
    {
      businessId: s.businessId,
      result: "done",
      amountCents,
      parts,
      serviceFeeCents,
      paymentMethod,
      confirmPartsAboveAmount: true,
    },
    randomUUID(),
  );
  expect(closed.status, await closed.clone().text()).toBe(200);
  return jobId;
}

const byTech = (costCents: number) => ({
  name: "Pins",
  quantity: 1,
  costCents,
  paidBy: "tech" as const,
});
const byBusiness = (costCents: number) => ({
  name: "Cylinder",
  quantity: 1,
  costCents,
  paidBy: "business" as const,
});

const money = (s: Shop, who: Person, jobId: string, businessId = s.businessId) =>
  send(who.app, who.bearer, "GET", `/v1/jobs/${jobId}/money?businessId=${businessId}`);

interface MoneyAnswer {
  money: Record<string, unknown>;
}

async function moneyOf(response: Response) {
  expect(response.status, await response.clone().text()).toBe(200);
  return ((await response.json()) as MoneyAnswer).money;
}

const codeOf = async (response: Response) => ((await response.json()) as ApiError).error.code;

async function expectError(response: Response, status: number, code: string) {
  expect(response.status, await response.clone().text()).toBe(status);
  expect(await codeOf(response)).toBe(code);
}

/** A member of the shop with its own role holding `actions` (no owner keys). */
async function officePerson(s: Shop, key: string, actions: string[]): Promise<Person> {
  const office = await person();
  await db.admin`
    insert into identity.users (id, phone, name)
    select id, '+' || phone, ${key} from auth.users where id = ${office.userId}
    on conflict (id) do nothing`;
  const roleId = randomUUID();
  await db.admin`
    insert into identity.roles (id, business_id, key, name)
    values (${roleId}, ${s.businessId}, ${key}, ${key})`;
  for (const action of actions) {
    await db.admin`
      insert into identity.role_permissions (business_id, role_id, permission_key)
      values (${s.businessId}, ${roleId}, ${action})`;
  }
  await db.admin`
    insert into identity.memberships (business_id, user_id, role_id, active)
    values (${s.businessId}, ${office.userId}, ${roleId}, true)`;
  return { ...office, bearer: (await db.tokenFor(office.userId)).bearer };
}

describe("GET /v1/jobs/{jobId}/money against the real database (B316)", () => {
  // Spec: agent-os/specs/2027-01-02-0230-service-fee-and-part-prices (B1008)
  it("Given a $135 job closed with a $49 fee and a $75 deadbolt that cost $40, when the owner asks for its money, then it has the customer's lines, the part with its cost, and $35 above the cost", async () => {
    const s = await shop();
    const deadbolt = { ...byTech(4000), name: "Deadbolt", customerCents: 7500 };
    const jobId = await doneJob(s, {
      amountCents: 25900,
      serviceFeeCents: 4900,
      parts: [deadbolt, byBusiness(1000)],
    });

    expect(await moneyOf(await money(s, s.olive, jobId))).toMatchObject({
      amountCents: 25900,
      customerLines: {
        jobCents: 13500,
        serviceFeeCents: 4900,
        parts: [{ name: "Deadbolt", quantity: 1, customerCents: 7500 }],
      },
      parts: [deadbolt, { ...byBusiness(1000), customerCents: null }],
      partsAboveCostCents: 3500,
    });
  });

  it("Given a done job of $150, parts $25 paid by the tech, cash, tech percent 35%, when the owner asks for its money, then the answer is 200 with amount 15000, `cash`, paid to `tech`, percent 35, the tech's and the business's names, parts by tech 2500, parts by business 0, tech cut 4375 and business cut 8125", async () => {
    const s = await shop();
    const jobId = await doneJob(s, { amountCents: 15000, parts: [byTech(2500)] });

    const response = await money(s, s.olive, jobId);

    expect(await moneyOf(response)).toEqual({
      amountCents: 15000,
      paymentMethod: "cash",
      paidTo: "tech",
      techPercent: 35,
      businessPercent: 65,
      techName: "Dani",
      businessName: "Bright Home",
      customerLines: null,
      parts: [{ ...byTech(2500), customerCents: null }],
      partsAboveCostCents: 0,
      partsByTechCents: 2500,
      partsByBusinessCents: 0,
      techCutCents: 4375,
      businessCutCents: 8125,
      receiptSentAt: null,
      taxBasisPoints: null,
      taxCents: 0,
      totalCents: 15000,
    });
  }, 60_000);

  it("Given a done job of $200, parts $40 paid by the tech, tech percent 35%, when the owner asks, then the tech cut is 5600 and the business cut is 10400 (shares $96 and $104 less the tech's parts)", async () => {
    const s = await shop();
    const jobId = await doneJob(s, { amountCents: 20000, parts: [byTech(4000)] });

    const response = await money(s, s.olive, jobId);

    expect(await moneyOf(response)).toMatchObject({ techCutCents: 5600, businessCutCents: 10400 });
  }, 60_000);

  it("Given a done job of $40, parts $50 paid by the tech, tech percent 35%, when the owner asks, then the tech cut is -350 and the business cut is -650 (the leftover cent of loss goes to the business)", async () => {
    const s = await shop();
    const jobId = await doneJob(s, { amountCents: 4000, parts: [byTech(5000)] });

    const response = await money(s, s.olive, jobId);

    expect(await moneyOf(response)).toMatchObject({ techCutCents: -350, businessCutCents: -650 });
  }, 60_000);

  it("Given parts paid by both the tech and the business, when the owner asks, then each payer's parts are answered apart and each cut is its share less its own parts", async () => {
    const s = await shop();
    const jobId = await doneJob(s, {
      amountCents: 15000,
      parts: [byTech(2500), byBusiness(1000)],
    });
    const [shares] = await db.admin<{ tech: number; business: number }[]>`
      select tech_share_cents::int as tech, business_share_cents::int as business
        from jobs.jobs where id = ${jobId}`;

    const response = await money(s, s.olive, jobId);

    expect(await moneyOf(response)).toMatchObject({
      customerLines: null,
      parts: [
        { ...byTech(2500), customerCents: null },
        { ...byBusiness(1000), customerCents: null },
      ],
      partsAboveCostCents: 0,
      partsByTechCents: 2500,
      partsByBusinessCents: 1000,
      techCutCents: (shares?.tech ?? Number.NaN) - 2500,
      businessCutCents: (shares?.business ?? Number.NaN) - 1000,
    });
  }, 60_000);

  it("Given a done job with no parts, when the owner asks, then both parts totals are 0 and the two cuts add up to the amount", async () => {
    const s = await shop();
    const jobId = await doneJob(s, { amountCents: 15000 });

    const answer = await moneyOf(await money(s, s.olive, jobId));

    expect(answer).toMatchObject({ partsByTechCents: 0, partsByBusinessCents: 0 });
    expect(Number(answer.techCutCents) + Number(answer.businessCutCents)).toBe(15000);
  }, 60_000);

  it("Given a done job whose amount the owner corrected, when the owner asks, then the corrected amount and its new split are answered", async () => {
    const s = await shop();
    const jobId = await doneJob(s, { amountCents: 15000, parts: [byTech(2500)] });
    const corrected = await post(
      s.olive.app,
      s.olive.bearer,
      `/v1/jobs/${jobId}/correct-amount`,
      { businessId: s.businessId, amountCents: 20000, reason: "Customer paid more" },
      randomUUID(),
    );
    expect(corrected.status, await corrected.clone().text()).toBe(200);

    const response = await money(s, s.olive, jobId);

    expect(await moneyOf(response)).toMatchObject({
      amountCents: 20000,
      customerLines: null,
      parts: [{ ...byTech(2500), customerCents: null }],
      partsAboveCostCents: 0,
      partsByTechCents: 2500,
      techCutCents: 6125,
      businessCutCents: 11375,
    });
  }, 60_000);

  it("Given a done job paid by card, when the owner asks, then the answer has `card` and paid to `business`", async () => {
    const s = await shop();
    const jobId = await doneJob(s, { amountCents: 15000, paymentMethod: "card" });

    const response = await money(s, s.olive, jobId);

    expect(await moneyOf(response)).toMatchObject({ paymentMethod: "card", paidTo: "business" });
  }, 60_000);

  it("Given the tech of the job is no longer a member, when the owner asks, then `techName` is null and the money is still answered", async () => {
    const s = await shop();
    const jobId = await doneJob(s, { amountCents: 15000, parts: [byTech(2500)] });
    await db.admin`
      insert into identity.erased_members (business_id, user_id, erased_at)
      values (${s.businessId}, ${s.dani.userId}, now())`;

    const response = await money(s, s.olive, jobId);

    expect(await moneyOf(response)).toMatchObject({
      techName: null,
      amountCents: 15000,
      techCutCents: 4375,
      businessCutCents: 8125,
    });
  }, 60_000);

  it("Given an open job (new to arrived), when the owner asks, then the answer is 409 `illegal_status_change`", async () => {
    const s = await shop();
    const jobId = await arrivedJob(s);

    const response = await money(s, s.olive, jobId);

    await expectError(response, 409, "illegal_status_change");
  }, 60_000);

  it("Given a customer canceled job, when the owner asks, then the answer is 409 `illegal_status_change`", async () => {
    const s = await shop();
    const jobId = await arrivedJob(s);
    const canceled = await post(
      s.dani.app,
      s.dani.bearer,
      `/v1/jobs/${jobId}/close`,
      { businessId: s.businessId, result: "customer_canceled", cancelReason: "No one home" },
      randomUUID(),
    );
    expect(canceled.status, await canceled.clone().text()).toBe(200);

    const response = await money(s, s.olive, jobId);

    await expectError(response, 409, "illegal_status_change");
  }, 60_000);
});

describe("GET /v1/jobs/{jobId}/money permissions against the real database (B316)", () => {
  it("Given an owner of business A, when they ask for the money of a business B job, then the answer is 404 `not_found`", async () => {
    const a = await shop("A Locks");
    const b = await shop("B Locks");
    const jobId = await doneJob(b, { amountCents: 15000 });
    const ownJob = await doneJob(a, { amountCents: 15000 });
    const own = await money(a, a.olive, ownJob);

    const inOwnBusiness = await money(a, a.olive, jobId);
    const inOtherBusiness = await money(a, a.olive, jobId, b.businessId);

    expect(own.status, await own.clone().text()).toBe(200);
    await expectError(inOwnBusiness, 404, "not_found");
    await expectError(inOtherBusiness, 404, "not_found");
  }, 60_000);

  it("Given a tech, when they ask for the money of their own done job, then the answer is 403 `permission_denied`", async () => {
    const s = await shop();
    const jobId = await doneJob(s, { amountCents: 15000 });

    const response = await money(s, s.dani, jobId);

    await expectError(response, 403, "permission_denied");
  }, 60_000);

  it("Given a member whose `job.view_all` was turned off after the token was issued, when they ask, then the answer is 404 `not_found` (checked live)", async () => {
    const s = await shop();
    const jobId = await doneJob(s, { amountCents: 15000 });
    const office = await officePerson(s, "office", ["job.view_all"]);
    const allowed = await money(s, office, jobId);
    await db.admin`
      delete from identity.role_permissions
       where business_id = ${s.businessId} and permission_key = 'job.view_all'
         and role_id = (select role_id from identity.memberships
                         where business_id = ${s.businessId} and user_id = ${office.userId})`;

    const response = await money(s, office, jobId);

    expect(allowed.status, await allowed.clone().text()).toBe(200);
    await expectError(response, 404, "not_found");
  }, 60_000);

  it("Given no such job, or a deleted job, when the owner asks, then the answer is 404 `not_found`", async () => {
    const s = await shop();
    const jobId = await doneJob(s, { amountCents: 15000 });
    const before = await money(s, s.olive, jobId);
    await db.admin`update jobs.jobs set deleted_at = now() where id = ${jobId}`;

    const missing = await money(s, s.olive, randomUUID());
    const deleted = await money(s, s.olive, jobId);

    expect(before.status, await before.clone().text()).toBe(200);
    await expectError(missing, 404, "not_found");
    await expectError(deleted, 404, "not_found");
  }, 60_000);

  it("Given no sign-in, when anyone asks, then the answer is 401 `not_signed_in`", async () => {
    const s = await shop();
    const jobId = await doneJob(s, { amountCents: 15000 });
    const signedIn = await money(s, s.olive, jobId);

    const response = await s.olive.app.request(
      `/v1/jobs/${jobId}/money?businessId=${s.businessId}`,
    );

    expect(signedIn.status, await signedIn.clone().text()).toBe(200);
    await expectError(response, 401, "not_signed_in");
  }, 60_000);
});

// B319: getJobMoney answers `receiptSentAt`. The job is closed done with the customer's email
// through the real route, the receipt is asked for (B717), and the outbox delivers JobDone to the messaging listener, which sends
// the receipt through the fake email port and saves the mark. The SQL rules are in
// supabase/tests/receipt_sent_mark.sql.
// Spec: agent-os/specs/2026-12-21-1122-receipt-sent-mark

/** A shop with a postal address (the receipt needs one to send). */
async function shopWithAddress(name = "Bright Home") {
  const s = await shop(name);
  await db.admin`
    update identity.businesses
       set address_street = '412 7th St', address_city = 'Austin', address_region = 'TX',
           address_postal_code = '78701', address_country = 'US'
     where id = ${s.businessId}`;
  return s;
}

/** Dani closes the job done for $150 cash with the customer's email; the receipt is asked for and JobDone delivered. */
async function doneJobWithReceipt(s: Shop) {
  const email = createFakeEmailSender();
  const app = db.app({ email } as Parameters<TestDb["app"]>[0]);
  const jobId = await arrivedJob(s);
  const closed = await post(
    app,
    s.dani.bearer,
    `/v1/jobs/${jobId}/close`,
    {
      businessId: s.businessId,
      result: "done",
      amountCents: 15000,
      parts: [byTech(2500)],
      paymentMethod: "cash",
      customerEmail: "carla@example.com",
    },
    randomUUID(),
  );
  expect(closed.status, await closed.clone().text()).toBe(200);
  await queueReceipt(db.admin, jobId);
  const before = Date.now();
  await app.outbox.deliverDue();
  const after = Date.now();
  expect(email.sent.filter((message) => message.subject.startsWith("Your receipt"))).toHaveLength(
    1,
  );
  return { jobId, before, after };
}

describe("GET /v1/jobs/{jobId}/money receiptSentAt against the real database (B319)", () => {
  it("Given a done job whose receipt email was sent, when the owner asks for its money, then `receiptSentAt` is the time it was sent", async () => {
    const s = await shopWithAddress();
    const { jobId, before, after } = await doneJobWithReceipt(s);

    const answer = await moneyOf(await money(s, s.olive, jobId));

    expect(answer).toMatchObject({
      amountCents: 15000,
      customerLines: null,
      parts: [{ ...byTech(2500), customerCents: null }],
      partsAboveCostCents: 0,
      partsByTechCents: 2500,
      techCutCents: 4375,
      businessCutCents: 8125,
    });
    const sentAt = String(answer.receiptSentAt);
    expect(sentAt).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/);
    expect(Date.parse(sentAt)).toBeGreaterThanOrEqual(before - 1000);
    expect(Date.parse(sentAt)).toBeLessThanOrEqual(after + 1000);
  }, 60_000);

  it("Given a done job with no receipt sent, when the owner asks, then `receiptSentAt` is null and the rest of the money is as before", async () => {
    const s = await shopWithAddress();
    const jobId = await doneJob(s, { amountCents: 15000, parts: [byTech(2500)] });

    const response = await money(s, s.olive, jobId);

    expect(await moneyOf(response)).toEqual({
      amountCents: 15000,
      paymentMethod: "cash",
      paidTo: "tech",
      techPercent: 35,
      businessPercent: 65,
      techName: "Dani",
      businessName: "Bright Home",
      customerLines: null,
      parts: [{ ...byTech(2500), customerCents: null }],
      partsAboveCostCents: 0,
      partsByTechCents: 2500,
      partsByBusinessCents: 0,
      techCutCents: 4375,
      businessCutCents: 8125,
      receiptSentAt: null,
      taxBasisPoints: null,
      taxCents: 0,
      totalCents: 15000,
    });
  }, 60_000);
});

describe("GET /v1/jobs/{jobId}/money receiptSentAt permissions against the real database (B319)", () => {
  it("Given an owner of business A, when they ask for the money of a business B job with a receipt sent, then the answer is 404 `not_found`", async () => {
    const a = await shopWithAddress("A Locks");
    const b = await shopWithAddress("B Locks");
    const { jobId } = await doneJobWithReceipt(b);
    const theirs = await money(b, b.olive, jobId);

    const inOwnBusiness = await money(a, a.olive, jobId);
    const inOtherBusiness = await money(a, a.olive, jobId, b.businessId);

    expect((await moneyOf(theirs)).receiptSentAt).toEqual(expect.any(String));
    await expectError(inOwnBusiness, 404, "not_found");
    await expectError(inOtherBusiness, 404, "not_found");
  }, 60_000);

  it("Given a tech, when they ask for the money of their own done job, then the answer is 403 `permission_denied`", async () => {
    const s = await shopWithAddress();
    const { jobId } = await doneJobWithReceipt(s);

    const response = await money(s, s.dani, jobId);

    await expectError(response, 403, "permission_denied");
  }, 60_000);
});
