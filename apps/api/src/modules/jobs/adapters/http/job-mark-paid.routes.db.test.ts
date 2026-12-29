// Spec: agent-os/specs/2026-12-29-1700-close-not-paid. The SQL rules: supabase/tests/close_not_paid.sql.
import { randomUUID } from "node:crypto";
import type { ApiError, Board, JobClose, JobDetail, JobsTablePage } from "@jovi/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { inOrderAtJobRow, startTestDb, type TestDb } from "../../../../platform/testing";

let db: TestDb;

beforeAll(async () => {
  db = await startTestDb();
}, 60_000);

afterAll(async () => {
  await db?.stop();
});

let phoneCount = 0;
const nextPhone = () => `+1512556${String(8000 + phoneCount++).padStart(4, "0")}`;

type App = ReturnType<TestDb["app"]>;

const post = (app: App, bearer: string, path: string, body: unknown, key?: string) =>
  app.request(path, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${bearer}`,
      ...(key ? { "idempotency-key": key } : {}),
    },
    body: JSON.stringify(body),
  });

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

/** An owner and one tech who joined by invite. */
async function shop() {
  const owner = await person();
  const businessId = randomUUID();
  const created = await post(owner.app, owner.bearer, "/v1/businesses", {
    id: businessId,
    name: "Lone Star Locks",
    timeZone: "America/Chicago",
    tradePack: "locksmith",
  });
  expect(created.status).toBe(201);
  const ownerCaller: Person = { ...owner, bearer: (await db.tokenFor(owner.userId)).bearer };

  const tech = await person();
  const phone = await db.admin`select phone from auth.users where id = ${tech.userId}`;
  const invite = await post(ownerCaller.app, ownerCaller.bearer, "/v1/invites", {
    businessId,
    phone: `+${phone[0]?.phone}`,
    name: "Ann",
  });
  expect(invite.status).toBe(201);
  const { token } = (await invite.json()) as { token: string };
  const joined = await post(tech.app, tech.bearer, "/v1/invites/join", { token });
  expect(joined.status).toBe(200);
  const bearer = (await db.tokenFor(tech.userId)).bearer;
  const ann: Person = { ...tech, bearer };
  return { businessId, owner: ownerCaller, ann };
}

type Shop = Awaited<ReturnType<typeof shop>>;

/** A new job of the shop, with nobody on it. */
async function newJob(s: Shop) {
  const [type] = await db.admin`
    select id, fields from jobs.job_types where business_id = ${s.businessId} order by sort limit 1`;
  const customFields = Object.fromEntries(
    ((type?.fields ?? []) as { key: string; type: string; required: boolean }[])
      .filter((field) => field.required)
      .map((field) => [field.key, field.type === "number" ? 1 : "x"]),
  );
  const jobId = randomUUID();
  const created = await post(s.owner.app, s.owner.bearer, "/v1/jobs", {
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
  return jobId;
}

/** A job of Ann's, or of the one given, arrived. */
async function arrivedJob(s: Shop, tech = s.ann) {
  const jobId = await newJob(s);
  const assigned = await post(s.owner.app, s.owner.bearer, `/v1/jobs/${jobId}/assign`, {
    businessId: s.businessId,
    techId: tech.userId,
    allowOverlap: true,
  });
  expect(assigned.status, await assigned.clone().text()).toBe(200);
  for (const status of ["on_the_way", "arrived"]) {
    const moved = await post(tech.app, tech.bearer, `/v1/jobs/${jobId}/status`, {
      businessId: s.businessId,
      status,
    });
    expect(moved.status, await moved.clone().text()).toBe(200);
  }
  return jobId;
}

const codeOf = async (response: Response) =>
  ((await response.clone().json()) as ApiError).error.code;

const closeNotPaid = (s: Shop, caller: Person, jobId: string, more: object, key = randomUUID()) =>
  post(
    caller.app,
    caller.bearer,
    `/v1/jobs/${jobId}/close`,
    { businessId: s.businessId, result: "not_paid", ...more },
    key,
  );

const markPaid = (s: Shop, caller: Person, jobId: string, more: object, key = randomUUID()) =>
  post(
    caller.app,
    caller.bearer,
    `/v1/jobs/${jobId}/mark-paid`,
    { businessId: s.businessId, ...more },
    key,
  );

const closeOf = async (response: Response) => {
  expect(response.status, await response.clone().text()).toBe(200);
  return ((await response.json()) as { close: JobClose }).close;
};

const moves = async (jobId: string) =>
  (await db.admin`select cents::int as cents from ledger.entries where job_id = ${jobId}`).map(
    ({ cents }) => cents,
  );

const setPercent = (s: Shop, percent: number) =>
  db.admin`update identity.memberships set tech_percent = ${percent}
            where business_id = ${s.businessId} and user_id = ${s.ann.userId}`;

describe("close a job as not paid", () => {
  it("Given Ann's arrived job, when she closes it as not paid with a price and tax, then it is done, `notPaid` has the total and no ledger row is written", async () => {
    const s = await shop();
    const jobId = await arrivedJob(s);

    const close = await closeOf(
      await closeNotPaid(s, s.ann, jobId, {
        amountCents: 20_000,
        taxBasisPoints: 825,
        customerEmail: "carla@example.com",
        nextTimeNote: "Side gate sticks",
      }),
    );

    expect(close).toMatchObject({
      result: "done",
      money: null,
      notPaid: { amountCents: 20_000, taxBasisPoints: 825, taxCents: 1650, totalCents: 21_650 },
    });
    expect(await moves(jobId)).toEqual([]);
    const [saved] = await db.admin`
      select c.email, n.body from jobs.jobs j
        join customers.customers c on c.id = j.customer_id
        join jobs.next_time_notes n on n.job_id = j.id where j.id = ${jobId}`;
    expect(saved).toEqual({ email: "carla@example.com", body: "Side gate sticks" });
  });

  it("Given parts above the price and no confirm, then 409 `parts_above_amount_not_confirmed`; with no price nothing is asked", async () => {
    const s = await shop();
    const jobId = await arrivedJob(s);
    const parts = [{ name: "Lock", quantity: 1, costCents: 5000, paidBy: "tech" }];

    const refused = await closeNotPaid(s, s.ann, jobId, { amountCents: 4000, parts });
    expect([refused.status, await codeOf(refused)]).toEqual([
      409,
      "parts_above_amount_not_confirmed",
    ]);

    const close = await closeOf(await closeNotPaid(s, s.ann, jobId, { parts }));
    expect(close.notPaid).toMatchObject({ amountCents: null, totalCents: null });

    const paid = await markPaid(s, s.owner, jobId, { amountCents: 4000, paymentMethod: "card" });
    expect(await codeOf(paid)).toBe("parts_above_amount_not_confirmed");
  });

  it("Given not paid jobs, when the owner reads the table, Today and the job, then all say not paid", async () => {
    const s = await shop();
    const jobId = await arrivedJob(s);
    await closeOf(await closeNotPaid(s, s.ann, jobId, { amountCents: 20_000 }));
    const get = async <T>(path: string) => {
      const read = await s.owner.app.request(path, {
        headers: { authorization: `Bearer ${s.owner.bearer}` },
      });
      expect(read.status, await read.clone().text()).toBe(200);
      return (await read.json()) as T;
    };

    const table = await post(s.owner.app, s.owner.bearer, "/v1/jobs-table/search", {
      businessId: s.businessId,
      withUnpaid: true,
      unpaid: true,
    });
    const page = (await table.json()) as JobsTablePage;
    expect(page.items).toMatchObject([
      { id: jobId, needsYou: "unpaid", unpaidInvoice: null, notPaid: { totalCents: 20_000 } },
    ]);
    expect(page.totals).toMatchObject({ paidCents: 0, unpaidCents: 20_000 });

    const board = await get<Board>(`/v1/board?businessId=${s.businessId}`);
    expect(board.closed).toMatchObject([
      { id: jobId, isUnpaid: true, notPaid: { totalCents: 20_000 } },
    ]);
    expect(board.totals.paidCents).toBe(0);

    const { job } = await get<{ job: JobDetail }>(`/v1/jobs/${jobId}?businessId=${s.businessId}`);
    expect(job.notPaid).toMatchObject({ amountCents: 20_000 });
  });
});

describe("a job that can't be closed as not paid", () => {
  it("Given a new and a canceled job, when they are closed as not paid, then 409 `illegal_status_change`", async () => {
    const s = await shop();
    const jobId = await newJob(s);
    const body = { amountCents: 20_000 };
    const early = await closeNotPaid(s, s.owner, jobId, body);
    expect([early.status, await codeOf(early)]).toEqual([409, "illegal_status_change"]);

    const cancel = { businessId: s.businessId, reason: "Customer found keys" };
    const canceled = await post(s.owner.app, s.owner.bearer, `/v1/jobs/${jobId}/cancel`, cancel);
    expect(canceled.status, await canceled.clone().text()).toBe(200);
    const late = await closeNotPaid(s, s.owner, jobId, body);
    expect([late.status, await codeOf(late)]).toEqual([409, "illegal_status_change"]);
  });
});

describe("mark a job paid", () => {
  it("Given a job closed not paid at $200 at 30%, when the percent changes and Ann marks it paid in cash she has, then the percent of the close is used and one move of -$140 is hers", async () => {
    const s = await shop();
    await setPercent(s, 30);
    const jobId = await arrivedJob(s);
    await closeOf(await closeNotPaid(s, s.ann, jobId, { amountCents: 20_000 }));
    await setPercent(s, 50);

    const key = randomUUID();
    const body = { amountCents: 20_000, paymentMethod: "cash" };
    const close = await closeOf(await markPaid(s, s.ann, jobId, body, key));
    const again = await closeOf(await markPaid(s, s.ann, jobId, body, key));

    expect(close).toMatchObject({
      notPaid: null,
      money: { amountCents: 20_000, paidTo: "tech", techPercent: 30, techShareCents: 6000 },
    });
    expect(again).toEqual(close);
    expect(await moves(jobId)).toEqual([-14_000]);
  });

  it("Given a job closed with no price, when the owner marks it paid with $150 by card, then the move is +$45", async () => {
    const s = await shop();
    await setPercent(s, 30);
    const jobId = await arrivedJob(s);
    await closeOf(await closeNotPaid(s, s.ann, jobId, {}));

    const close = await closeOf(
      await markPaid(s, s.owner, jobId, { amountCents: 15_000, paymentMethod: "card" }),
    );

    expect(close.money).toMatchObject({ amountCents: 15_000, paidTo: "business" });
    expect(await moves(jobId)).toEqual([4500]);
  });

  it("Given a job not closed, or marked paid already, when it is marked paid, then 409; two at once: the second gets 409 and there is one move", async () => {
    const s = await shop();
    const jobId = await arrivedJob(s);
    const early = await markPaid(s, s.ann, jobId, { amountCents: 100, paymentMethod: "cash" });
    expect([early.status, await codeOf(early)]).toEqual([409, "illegal_status_change"]);
    await closeOf(await closeNotPaid(s, s.ann, jobId, { amountCents: 20_000 }));
    const body = { amountCents: 20_000, paymentMethod: "cash" };

    const [first, second] = (await inOrderAtJobRow(db.admin, jobId, [
      () => markPaid(s, s.ann, jobId, body),
      () => markPaid(s, s.owner, jobId, body),
    ])) as [Response, Response];

    expect([first.status, second.status]).toEqual([200, 409]);
    expect(await moves(jobId)).toHaveLength(1);
  });

  it("Given a job closed as paid, when it is marked paid, then 409 `illegal_status_change` and its one move stays", async () => {
    const s = await shop();
    await setPercent(s, 30);
    const jobId = await arrivedJob(s);
    const body = { amountCents: 20_000, paymentMethod: "cash" };
    const close = { businessId: s.businessId, result: "done", ...body };
    await closeOf(
      await post(s.ann.app, s.ann.bearer, `/v1/jobs/${jobId}/close`, close, randomUUID()),
    );

    const refused = await markPaid(s, s.ann, jobId, body);

    expect([refused.status, await codeOf(refused)]).toEqual([409, "illegal_status_change"]);
    expect(await moves(jobId)).toEqual([-14_000]);
  });

  it("Given a part Ann paid, when her job is marked paid by card, then she gets it back first, and the job stays on the day it was closed", async () => {
    const s = await shop();
    await setPercent(s, 30);
    const jobId = await arrivedJob(s);
    const parts = [{ name: "Lock", quantity: 1, costCents: 5000, paidBy: "tech" }];
    const closed = await closeOf(
      await closeNotPaid(s, s.ann, jobId, { amountCents: 20_000, parts }),
    );

    const paid = await closeOf(
      await markPaid(s, s.owner, jobId, { amountCents: 20_000, paymentMethod: "card" }),
    );

    // $50 back, then 30% of the $150 left.
    expect(paid.money).toMatchObject({ partsCents: 5000, techShareCents: 9500 });
    expect(paid.closedAt).toBe(closed.closedAt);
    expect(await moves(jobId)).toEqual([9500]);
  });

  it("Given an owner's own job closed as not paid, when they mark it paid, then no money moves", async () => {
    const s = await shop();
    const jobId = await arrivedJob(s, s.owner);
    await closeOf(await closeNotPaid(s, s.owner, jobId, { amountCents: 20_000 }));

    const paid = await closeOf(
      await markPaid(s, s.owner, jobId, { amountCents: 20_000, paymentMethod: "cash" }),
    );

    expect(paid.money).toMatchObject({ amountCents: 20_000 });
    expect(await moves(jobId)).toEqual([0]);
  });

  it("Given another business's owner, when they mark the job paid, then 404", async () => {
    const s = await shop();
    const jobId = await arrivedJob(s);
    await closeOf(await closeNotPaid(s, s.ann, jobId, { amountCents: 20_000 }));
    const other = await shop();

    const refused = await markPaid(other, other.owner, jobId, {
      amountCents: 20_000,
      paymentMethod: "cash",
    });

    expect(refused.status).toBe(404);
  });

  it("Given a not paid job, when its invoice is sent and marked paid, then 409 `job_not_paid`; marking the job paid pays it", async () => {
    const s = await shop();
    const jobId = await arrivedJob(s);
    await closeOf(
      await closeNotPaid(s, s.ann, jobId, {
        amountCents: 20_000,
        customerEmail: "carla@example.com",
      }),
    );
    await db.admin`
      update identity.businesses
         set phone = '+15125550100', address_street = '1 Main St', address_city = 'Austin',
             address_region = 'TX', address_postal_code = '78701', address_country = 'US'
       where id = ${s.businessId}`;
    const send = (path: string, more: object = {}) =>
      post(s.owner.app, s.owner.bearer, path, { businessId: s.businessId, ...more }, randomUUID());
    const created = await send(`/v1/jobs/${jobId}/invoices`);
    expect(created.status, await created.clone().text()).toBe(201);
    const { invoice } = (await created.json()) as { invoice: { id: string; totalCents: number } };
    expect(invoice.totalCents).toBe(20_000);

    const asPaid = await send(`/v1/invoices/${invoice.id}/send`, { paymentMethod: "cash" });
    expect(await codeOf(asPaid)).toBe("job_not_paid");
    const sent = await send(`/v1/invoices/${invoice.id}/send`);
    expect(sent.status, await sent.clone().text()).toBe(200);
    const paid = await send(`/v1/invoices/${invoice.id}/pay`, { paymentMethod: "cash" });
    expect([paid.status, await codeOf(paid)]).toEqual([409, "job_not_paid"]);

    await closeOf(
      await markPaid(s, s.owner, jobId, { amountCents: 20_000, paymentMethod: "zelle" }),
    );
    const [row] = await db.admin`
      select status, payment_method from documents.invoices where id = ${invoice.id}`;
    expect(row).toEqual({ status: "paid", payment_method: "zelle" });
  });

  it("Given an arrived job whose invoice is paid, when it is closed as not paid, then 409 `invoice_paid` and it stays open", async () => {
    const s = await shop();
    const jobId = await arrivedJob(s);
    await db.admin`
      insert into documents.invoices (business_id, job_id, number, version, status, tax_basis_points,
                                      subtotal_cents, tax_cents, total_cents, business_name, sent_at,
                                      created_by, paid_at, paid_by, payment_method)
      select ${s.businessId}, ${jobId}, 1001, 1, 'paid', 0, 9000, 0, 9000, 'Key Pro', now(),
             j.created_by, now(), j.created_by, 'card'
        from jobs.jobs j where j.id = ${jobId}`;

    const refused = await closeNotPaid(s, s.ann, jobId, { amountCents: 9_000 });

    expect([refused.status, await codeOf(refused)]).toEqual([409, "invoice_paid"]);
    const [row] = await db.admin`select status from jobs.jobs where id = ${jobId}`;
    expect(row).toEqual({ status: "arrived" });
  });
});
