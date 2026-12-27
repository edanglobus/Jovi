// Spec: agent-os/specs/2026-12-25-2330-jobs-to-settle (B669). The list through the real routes on a
// real Postgres. Rows the routes can't make (canceled, caps): supabase/tests/jobs_to_settle.sql.
import { randomUUID } from "node:crypto";
import type { JobsToSettle, ListedBalance, SettleGroup } from "@jovi/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Db } from "../../../../platform/db";
import { recordQueries, startTestDb, type TestDb } from "../../../../platform/testing";

let db: TestDb;
let pool: Db;

beforeAll(async () => {
  db = await startTestDb();
  pool = db.openDb(4);
}, 60_000);

afterAll(async () => {
  await db?.stop();
});

let phoneCount = 0;
const nextPhone = () => `+1512557${String(1000 + phoneCount++).padStart(4, "0")}`;

type App = ReturnType<TestDb["app"]>;
interface Person {
  userId: string;
  phone: string;
  bearer: string;
  app: App;
}

const call = (who: Person, method: string, path: string, body?: unknown, key?: string) =>
  who.app.request(path, {
    method,
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${who.bearer}`,
      ...(key ? { "idempotency-key": key } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

async function ok<T = unknown>(pending: Response | Promise<Response>, status = 200): Promise<T> {
  const response = await pending;
  expect(response.status, await response.clone().text()).toBe(status);
  return (await response.json()) as T;
}

async function person(): Promise<Person> {
  const phone = nextPhone();
  const userId = await db.signUp(phone);
  const { bearer } = await db.tokenFor(userId);
  return { userId, phone, bearer, app: db.app({ db: pool }) };
}

const freshToken = async (who: Person): Promise<Person> => ({
  ...who,
  bearer: (await db.tokenFor(who.userId)).bearer,
});

/** An owner and one tech (Ann) who joined by invite. */
async function shop() {
  const founder = await person();
  const businessId = randomUUID();
  await ok(
    call(founder, "POST", "/v1/businesses", {
      id: businessId,
      name: "Lone Star Locks",
      timeZone: "America/Chicago",
      tradePack: "locksmith",
    }),
    201,
  );
  await db.admin`
    update identity.businesses
       set phone = '+15125550100', address_street = '100 Congress Ave', address_city = 'Austin',
           address_region = 'TX', address_postal_code = '78701', address_country = 'US'
     where id = ${businessId}`;
  const owner = await freshToken(founder);
  const joiner = await person();
  const { token } = await ok<{ token: string }>(
    call(owner, "POST", "/v1/invites", { businessId, phone: joiner.phone, name: "Ann" }),
    201,
  );
  await ok(call(joiner, "POST", "/v1/invites/join", { token }));
  return { businessId, owner, ann: await freshToken(joiner) };
}
type Shop = Awaited<ReturnType<typeof shop>>;

async function newJob(s: Shop) {
  const [type] = await db.admin`
    select id, fields from jobs.job_types where business_id = ${s.businessId} order by sort limit 1`;
  const customFields = Object.fromEntries(
    ((type?.fields ?? []) as { key: string; type: string; required: boolean }[])
      .filter((field) => field.required)
      .map((field) => [field.key, field.type === "number" ? 1 : "x"]),
  );
  const jobId = randomUUID();
  await ok(
    call(s.owner, "POST", "/v1/jobs", {
      id: jobId,
      businessId: s.businessId,
      phone: nextPhone(),
      customerName: "Grace Kim",
      address: "7 Cedar Ct, Austin",
      jobTypeId: type?.id,
      urgent: true,
      customFields,
    }),
    201,
  );
  await db.admin`
    update customers.customers set email = 'grace@example.com'
     where id = (select customer_id from jobs.jobs where id = ${jobId})`;
  return jobId;
}

/** A done job. card: the business holds the money and owes the worker. cash: the other way. */
async function doneJob(
  s: Shop,
  paymentMethod = "card",
  amountCents = 20_000,
  worker = s.ann,
  tax: { taxBasisPoints?: number } = {},
) {
  const jobId = await newJob(s);
  const { businessId } = s;
  await ok(
    call(s.owner, "POST", `/v1/jobs/${jobId}/assign`, {
      businessId,
      techId: worker.userId,
      allowOverlap: true,
    }),
  );
  for (const status of ["on_the_way", "arrived"]) {
    await ok(call(worker, "POST", `/v1/jobs/${jobId}/status`, { businessId, status }));
  }
  const body = { businessId, result: "done", amountCents, parts: [], paymentMethod, ...tax };
  await ok(call(worker, "POST", `/v1/jobs/${jobId}/close`, body, randomUUID()));
  return jobId;
}

async function sentInvoice(s: Shop, jobId: string, unitCents = 9_500, taxBasisPoints = 0) {
  const { businessId } = s;
  const lines = [{ text: "Rekey cylinder", quantity: 1, unitCents }];
  const made = await ok<{ invoice: { id: string } }>(
    call(
      s.owner,
      "POST",
      `/v1/jobs/${jobId}/invoices`,
      { businessId, lines, taxBasisPoints },
      randomUUID(),
    ),
    201,
  );
  const id = made.invoice.id;
  await ok(call(s.owner, "POST", `/v1/invoices/${id}/send`, { businessId }, randomUUID()));
  return id;
}

const listResponse = (s: Shop, who: Person = s.owner) =>
  call(who, "GET", `/v1/jobs-to-settle?businessId=${s.businessId}`);
const list = (s: Shop, who?: Person) => ok<JobsToSettle>(listResponse(s, who));

const balances = async (s: Shop) =>
  (
    await ok<{ balances: ListedBalance[] }>(
      call(s.owner, "GET", `/v1/balances?businessId=${s.businessId}`),
    )
  ).balances;

const customersOf = (answer: JobsToSettle) =>
  answer.groups.find((group) => group.kind === "customers");
const techOf = (answer: JobsToSettle, who: Person) =>
  answer.groups.find((group) => group.techId === who.userId);
const ids = (group: SettleGroup | undefined) => (group?.jobs ?? []).map((job) => job.jobId).sort();
const sum = (group: SettleGroup | undefined) =>
  (group?.jobs ?? []).reduce((total, job) => total + job.cents, 0);

async function openCents(s: Shop, jobId: string) {
  const [row] = await db.admin`
    select sum(e.cents)::int as cents from ledger.entries e
     where e.business_id = ${s.businessId} and e.job_id = ${jobId}
       and not exists (select 1 from ledger.settlement_entries se where se.entry_id = e.id)`;
  return row?.cents as number;
}

async function settle(s: Shop) {
  const body = { businessId: s.businessId, techId: s.ann.userId };
  await ok(call(s.owner, "POST", "/v1/settlements", body, randomUUID()), 201);
}

describe("GET /v1/jobs-to-settle on Postgres", () => {
  it("Given a done job with entries after the tech's last settle-up, when the list opens, then it is under that tech with its amount", async () => {
    const s = await shop();
    const jobId = await doneJob(s);

    const answer = await list(s);

    const group = techOf(answer, s.ann);
    expect(group).toMatchObject({ kind: "tech", techName: "Ann", jobCount: 1, settledAt: null });
    expect(group?.jobs).toEqual([
      expect.objectContaining({
        jobId,
        customerName: "Grace Kim",
        cents: await openCents(s, jobId),
        owes: "business",
        invoice: null,
        address: "7 Cedar Ct, Austin",
        techId: s.ann.userId,
        techName: "Ann",
        settledAt: null,
        bothOpen: false,
      }),
    ]);
  });

  it("Given that tech is settled up, when the list loads again, then those jobs are gone, and one with an unpaid invoice stays under Customers", async () => {
    const s = await shop();
    const plain = await doneJob(s);
    const unpaid = await doneJob(s, "cash");
    await sentInvoice(s, unpaid);
    const before = await list(s);

    await settle(s);
    const after = await list(s);

    expect(ids(techOf(before, s.ann))).toEqual([plain, unpaid].sort());
    expect(techOf(after, s.ann)).toBeUndefined();
    expect(ids(customersOf(after))).toEqual([unpaid]);
    // "Not settled" and "Customer owes you too" before, "Settled Dec 11" after.
    expect(customersOf(before)?.jobs[0]).toMatchObject({ settledAt: null, bothOpen: true });
    expect(customersOf(after)?.jobs[0]).toMatchObject({
      techName: "Ann",
      settledAt: expect.any(String),
      bothOpen: false,
    });
    expect(after.counts).toEqual({ all: 1, techs: 0, customers: 1 });
  });

  it("Given a done job with an unpaid invoice sent today, when the list opens, then it is under Customers owe you; when it is marked paid, it leaves", async () => {
    const s = await shop();
    const jobId = await doneJob(s);
    const invoiceId = await sentInvoice(s, jobId);

    const before = await list(s);
    await ok(
      call(
        s.owner,
        "POST",
        `/v1/invoices/${invoiceId}/pay`,
        { businessId: s.businessId, paymentMethod: "cash" },
        randomUUID(),
      ),
    );
    const after = await list(s);

    expect(customersOf(before)?.jobs).toEqual([
      expect.objectContaining({
        jobId,
        cents: 9_500,
        owes: "customer",
        invoice: expect.objectContaining({ id: invoiceId, days: 0 }),
      }),
    ]);
    expect(customersOf(after)).toBeUndefined();
    expect(after.totals.customersOweCents).toBe(0);
  });

  it("Given a job open with both the tech and the customer, when it is counted, then All counts it once and each side once", async () => {
    const s = await shop();
    const both = await doneJob(s);
    await doneJob(s);
    await sentInvoice(s, both);

    const answer = await list(s);

    expect(answer.counts).toEqual({ all: 2, techs: 2, customers: 1 });
    expect(ids(customersOf(answer))).toEqual([both]);
    expect(ids(techOf(answer, s.ann))).toContain(both);
    expect(answer.groups.map((group) => group.kind)).toEqual(["customers", "tech"]);
  });

  it("Given a tech with 6 jobs, when the group is summed, then the lines add up to its title, and to `listBalances`", async () => {
    const s = await shop();
    const jobs: string[] = [];
    for (let n = 1; n <= 6; n++) {
      jobs.push(await doneJob(s, n % 3 === 0 ? "card" : "cash", n * 1_000));
    }

    const answer = await list(s);
    const [balance] = await balances(s);

    const group = techOf(answer, s.ann);
    expect(group?.jobCount).toBe(6);
    expect(group?.jobs.map((job) => job.jobId)).toEqual([...jobs].reverse());
    expect(sum(group)).toBe(group?.totalCents);
    expect(group?.totalCents).toBe(balance?.balanceCents);
  });

  it("Given a corrected job, when it shows, then its amount is the sum of its open entries", async () => {
    const s = await shop();
    const jobId = await doneJob(s);
    await settle(s);
    const correct = (amountCents: number) =>
      ok(
        call(
          s.owner,
          "POST",
          `/v1/jobs/${jobId}/correct-amount`,
          { businessId: s.businessId, amountCents, reason: "Second lock" },
          randomUUID(),
        ),
      );
    await correct(30_000);
    await correct(25_000);

    const answer = await list(s);

    const group = techOf(answer, s.ann);
    expect(group?.jobCount).toBe(1);
    expect(group?.jobs.map((job) => [job.jobId, job.cents])).toEqual([
      [jobId, await openCents(s, jobId)],
    ]);
    expect(group?.totalCents).toBe(await openCents(s, jobId));
  });

  it("Given a person who left with an open balance, when the list opens, then they are in it", async () => {
    const s = await shop();
    const jobId = await doneJob(s);
    await ok(call(s.ann, "POST", "/v1/members/leave", { businessId: s.businessId }));

    const answer = await list(s);

    expect(techOf(answer, s.ann)).toMatchObject({ techName: "Ann", jobCount: 1 });
    expect(ids(techOf(answer, s.ann))).toEqual([jobId]);
  });

  it("Given a canceled job, or a job the owner did alone and was paid for, when the list opens, then it is not in it", async () => {
    const s = await shop();
    const kept = await doneJob(s);
    const canceled = await newJob(s);
    await sentInvoice(s, canceled);
    await ok(
      call(s.owner, "POST", `/v1/jobs/${canceled}/cancel`, {
        businessId: s.businessId,
        reason: "Changed mind",
      }),
    );
    await doneJob(s, "cash", 20_000, s.owner);

    const answer = await list(s);

    expect(answer.groups.map((group) => group.techId)).toEqual([s.ann.userId]);
    expect(ids(techOf(answer, s.ann))).toEqual([kept]);
    expect(answer.counts).toEqual({ all: 1, techs: 1, customers: 0 });
  });

  it("Given an owner with an open balance that is not 0, when the list opens, then they have a group with `listBalances`' balance, without their jobs that sum to 0", async () => {
    const s = await shop();
    const jobId = await doneJob(s, "cash");
    // Ann becomes an owner with her balance still open.
    await db.admin`
      update identity.memberships m set role_id = r.id
        from identity.roles r
       where m.business_id = ${s.businessId} and m.user_id = ${s.ann.userId}
         and r.business_id = m.business_id and r.key = 'owner'`;
    await doneJob(s, "cash", 20_000, s.owner);

    const before = await list(s);
    const listed = (await balances(s)).find((balance) => balance.techId === s.ann.userId);
    await settle(s);
    const after = await list(s);

    expect(before.counts).toEqual({ all: 1, techs: 1, customers: 0 });
    expect(before.groups.map((group) => group.techId)).toEqual([s.ann.userId]);
    expect(ids(techOf(before, s.ann))).toEqual([jobId]);
    expect(techOf(before, s.ann)?.totalCents).toBe(listed?.balanceCents);
    expect(after.groups).toEqual([]);
  });

  it('Given no open money, when the list opens, then it says "All settled"', async () => {
    const s = await shop();
    await doneJob(s);
    await settle(s);

    const answer = await list(s);

    expect(answer).toEqual({
      counts: { all: 0, techs: 0, customers: 0 },
      totals: { techsOweCents: 0, youOweCents: 0, customersOweCents: 0 },
      groups: [],
    });
  });

  it("Given only done jobs have unpaid invoices, when the list opens, then Customers owe you equals the Unpaid and Insights totals, and tech titles equal `listBalances`", async () => {
    const s = await shop();
    await sentInvoice(s, await doneJob(s), 9_500);
    await sentInvoice(s, await doneJob(s, "cash"), 32_000);

    const answer = await list(s);
    const unpaid = await ok<{ totals: { unpaidCents: number } }>(
      call(s.owner, "POST", "/v1/jobs-table/search", {
        businessId: s.businessId,
        withUnpaid: true,
      }),
    );
    const insights = await ok<{ unpaid: { totalCents: number } }>(
      call(s.owner, "GET", `/v1/insights/money-to-act-on?businessId=${s.businessId}`),
    );
    const titles = await balances(s);

    expect(answer.totals.customersOweCents).toBe(41_500);
    expect(customersOf(answer)?.totalCents).toBe(41_500);
    expect([unpaid.totals.unpaidCents, insights.unpaid.totalCents]).toEqual([41_500, 41_500]);
    expect(answer.groups.filter((group) => group.kind === "tech")).toHaveLength(titles.length);
    for (const balance of titles) {
      expect(answer.groups.find((group) => group.techId === balance.techId)?.totalCents).toBe(
        balance.balanceCents,
      );
    }
  });

  it("Given a caller without `balance.view_all`, then 403; without `job.close`, then that group is left out", async () => {
    const s = await shop();
    const jobId = await doneJob(s);
    await sentInvoice(s, jobId);
    const tech = await listResponse(s, s.ann);
    // Taken after the token was made: the database checks the action live.
    await db.admin`
      delete from identity.role_permissions rp using identity.roles r
       where r.id = rp.role_id and r.business_id = ${s.businessId} and r.key = 'owner'
         and rp.permission_key = 'job.close'`;

    const answer = await list(s);

    expect(tech.status).toBe(403);
    expect(answer.groups.map((group) => group.kind)).toEqual(["tech"]);
    expect(answer.counts).toEqual({ all: 1, techs: 1, customers: 0 });
    expect(answer.totals.customersOweCents).toBeNull();
  });

  it("Given another business, when it asks, then 404, and its own list holds nothing of the first", async () => {
    const a = await shop();
    const b = await shop();
    await sentInvoice(a, await doneJob(a));

    const asked = await listResponse(a, b.owner);
    const own = await list(b);

    expect(asked.status).toBe(404);
    expect(own.groups).toEqual([]);
    expect(own.counts.all).toBe(0);
  });

  it("Given 1,000 open jobs, when the list opens, then the number of queries is the same as for 10 jobs, and each group has at most 50 jobs", async () => {
    /** A shop with `count` open jobs: copies of one real close. */
    async function shopWith(count: number) {
      const s = await shop();
      const jobId = await doneJob(s);
      await db.admin.begin(async (tx) => {
        await tx`set local session_replication_role = replica`;
        await tx`
          with copies as (
            insert into jobs.jobs
            select (jsonb_populate_record(j, jsonb_build_object(
                      'id', gen_random_uuid(), 'number', 10000 + n))).*
              from jobs.jobs j, generate_series(1, ${count - 1}) n
             where j.id = ${jobId}
            returning business_id, tech_id, id
          )
          insert into ledger.entries (business_id, tech_id, job_id, kind, cents)
          select business_id, tech_id, id, 'job', 100 from copies`;
      });
      return s;
    }
    const small = await shopWith(10);
    const big = await shopWith(1_000);
    const asked = async (s: Shop) => {
      const queries: string[] = [];
      const app = db.app({ db: recordQueries(pool, queries) });
      const answer = await list(s, { ...s.owner, app });
      return { answer, queries: queries.length };
    };

    const ten = await asked(small);
    const thousand = await asked(big);

    expect(thousand.queries).toBe(ten.queries);
    expect(techOf(ten.answer, small.ann)?.jobs).toHaveLength(10);
    expect(techOf(thousand.answer, big.ann)).toMatchObject({ jobCount: 1_000 });
    expect(techOf(thousand.answer, big.ann)?.jobs).toHaveLength(50);
    expect(thousand.answer.counts).toEqual({ all: 1_000, techs: 1_000, customers: 0 });
  });
});

// Spec: agent-os/specs/2026-12-26-0900-tax-on-top/b721.md (B721).
describe("GET /v1/jobs-to-settle: tax", () => {
  it("R6. Given a taxed job not settled, then its line in jobs to settle has the tax and the same cents as before; without `job.view_all` the tax is null", async () => {
    const s = await shop();
    const taxed = await doneJob(s, "cash", 10_000, s.ann, { taxBasisPoints: 800 });
    const plain = await doneJob(s, "cash", 10_000);
    const vic = await person();
    await db.admin`
      insert into identity.roles (business_id, key, name) values (${s.businessId}, 'money', 'Money')`;
    await db.admin`
      insert into identity.role_permissions (business_id, role_id, permission_key)
      select ${s.businessId}, id, 'balance.view_all' from identity.roles
       where business_id = ${s.businessId} and key = 'money'`;
    await db.admin`
      insert into identity.memberships (business_id, user_id, role_id)
      select ${s.businessId}, ${vic.userId}, id from identity.roles
       where business_id = ${s.businessId} and key = 'money'`;

    const asOwner = await list(s);
    const asVic = await list(s, await freshToken(vic));

    const taxes = (answer: JobsToSettle) =>
      Object.fromEntries(
        (techOf(answer, s.ann)?.jobs ?? []).map((job) => [job.jobId, job.taxCents]),
      );
    const cents = (answer: JobsToSettle, jobId: string) =>
      techOf(answer, s.ann)?.jobs.find((job) => job.jobId === jobId)?.cents;
    expect(taxes(asOwner)).toEqual({ [taxed]: 800, [plain]: 0 });
    expect(taxes(asVic)).toEqual({ [taxed]: null, [plain]: null });
    // The tech holds the customer's $8 of tax too.
    expect(cents(asOwner, taxed)).toBe(await openCents(s, taxed));
    expect(cents(asOwner, taxed)).toBe((cents(asOwner, plain) ?? 0) - 800);
  });

  it("A2. Given a $100 job closed with 8% tax and its invoice sent with 5%, when the owner opens the list, then the customer's line has `cents` 10500 and `invoice.taxCents` 500, and the tech's line has `taxCents` 800", async () => {
    const s = await shop();
    const jobId = await doneJob(s, "cash", 10_000, s.ann, { taxBasisPoints: 800 });
    await sentInvoice(s, jobId, 10_000, 500);

    const answer = await list(s);

    expect(customersOf(answer)?.jobs).toEqual([
      expect.objectContaining({
        jobId,
        cents: 10_500,
        invoice: expect.objectContaining({ taxCents: 500 }),
      }),
    ]);
    expect(techOf(answer, s.ann)?.jobs).toEqual([
      expect.objectContaining({ jobId, taxCents: 800 }),
    ]);
  });
});
