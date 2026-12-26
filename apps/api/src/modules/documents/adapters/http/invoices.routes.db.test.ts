// Specs: agent-os/specs/2026-12-22-1802-invoice-api, 2026-12-23-0002-undo-invoice-paid,
// 2026-12-26-1400-cancel-invoice
// Route tests on a real database: the money, numbers and frozen copy live in SQL, so a fake repo
// would only test itself.
import { randomUUID } from "node:crypto";
import { type ApiError, type Estimate, type Invoice, MAX_QUOTED_PRICE_CENTS } from "@jovi/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { inOrderAtJobRow, startTestDb, type TestDb } from "../../../../platform/testing";

let db: TestDb;
// One pool for everyone: a pool per person runs Postgres out of connections in a file this long.
let pool: ReturnType<TestDb["openDb"]>;

beforeAll(async () => {
  db = await startTestDb();
  pool = db.openDb(4);
}, 60_000);

afterAll(async () => {
  await db?.stop();
});

type App = ReturnType<TestDb["app"]>;

interface Person {
  userId: string;
  bearer: string;
  app: App;
}

let phoneCount = 0;
const nextPhone = () => `+1512558${String(1000 + phoneCount++).padStart(4, "0")}`;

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

async function person(): Promise<Person> {
  const userId = await db.signUp(nextPhone());
  const { bearer } = await db.tokenFor(userId);
  return { userId, bearer, app: db.app({ db: pool }) };
}

async function expectStatus(response: Response, status: number) {
  expect(response.status, await response.clone().text()).toBe(status);
  return response;
}

const shopDetails = {
  name: "Lone Star Locks",
  phone: "+15125550100",
  address: {
    street: "100 Congress Ave",
    unit: "Suite 5",
    city: "Austin",
    region: "TX",
    postalCode: "78701",
    country: "US",
  },
};

/** An owner and one tech (Ann) who joined by invite. The business has a phone and an address. */
async function shop() {
  const signedUp = await person();
  const businessId = randomUUID();
  await expectStatus(
    await call(signedUp, "POST", "/v1/businesses", {
      id: businessId,
      name: shopDetails.name,
      timeZone: "America/Chicago",
      tradePack: "locksmith",
    }),
    201,
  );
  const { address } = shopDetails;
  await db.admin`
    update identity.businesses
       set phone = ${shopDetails.phone}, address_street = ${address.street},
           address_unit = ${address.unit}, address_city = ${address.city},
           address_region = ${address.region}, address_postal_code = ${address.postalCode},
           address_country = ${address.country}
     where id = ${businessId}`;
  const owner = { ...signedUp, bearer: (await db.tokenFor(signedUp.userId)).bearer };

  const tech = await person();
  const [user] = await db.admin`select phone from auth.users where id = ${tech.userId}`;
  const invite = await expectStatus(
    await call(owner, "POST", "/v1/invites", { businessId, phone: `+${user?.phone}`, name: "Ann" }),
    201,
  );
  const { token } = (await invite.json()) as { token: string };
  await expectStatus(await call(tech, "POST", "/v1/invites/join", { token }), 200);
  const ann = { ...tech, bearer: (await db.tokenFor(tech.userId)).bearer };
  return { businessId, owner, ann };
}

type Shop = Awaited<ReturnType<typeof shop>>;

async function newJob(s: Shop, options: { email?: string | null; quotedPriceCents?: number } = {}) {
  const [type] = await db.admin`
    select id, fields from jobs.job_types where business_id = ${s.businessId} order by sort limit 1`;
  const customFields = Object.fromEntries(
    ((type?.fields ?? []) as { key: string; type: string; required: boolean }[])
      .filter((field) => field.required)
      .map((field) => [field.key, field.type === "number" ? 1 : "x"]),
  );
  const jobId = randomUUID();
  await expectStatus(
    await call(s.owner, "POST", "/v1/jobs", {
      id: jobId,
      businessId: s.businessId,
      phone: nextPhone(),
      customerName: "Carla Customer",
      address: "1 Main St, Austin",
      jobTypeId: type?.id,
      urgent: true,
      customFields,
      ...(options.quotedPriceCents ? { quotedPriceCents: options.quotedPriceCents } : {}),
    }),
    201,
  );
  const email = options.email === undefined ? "carla@example.com" : options.email;
  await db.admin`
    update customers.customers set email = ${email}
     where id = (select customer_id from jobs.jobs where id = ${jobId})`;
  return jobId;
}

async function assign(s: Shop, jobId: string) {
  await expectStatus(
    await call(s.owner, "POST", `/v1/jobs/${jobId}/assign`, {
      businessId: s.businessId,
      techId: s.ann.userId,
      allowOverlap: true,
    }),
    200,
  );
}

/** Ends the job: Ann closes it done in cash, or it is canceled or deleted. */
async function endJob(
  s: Shop,
  jobId: string,
  end: "done" | "canceled" | "deleted",
  amountCents = 20_000,
  tax: { taxBasisPoints?: number | null } = {},
) {
  if (end === "deleted") {
    await db.admin`update jobs.jobs set deleted_at = now() where id = ${jobId}`;
    return;
  }
  if (end === "canceled") {
    const body = { businessId: s.businessId, reason: "Changed mind" };
    await expectStatus(await call(s.owner, "POST", `/v1/jobs/${jobId}/cancel`, body), 200);
    return;
  }
  const [held] = await db.admin`select tech_id from jobs.jobs where id = ${jobId}`;
  if (!held?.tech_id) await assign(s, jobId);
  for (const status of ["on_the_way", "arrived"]) {
    await expectStatus(
      await call(s.ann, "POST", `/v1/jobs/${jobId}/status`, { businessId: s.businessId, status }),
      200,
    );
  }
  const body = {
    businessId: s.businessId,
    result: "done",
    amountCents,
    parts: [],
    paymentMethod: "cash",
    ...tax,
  };
  await expectStatus(await call(s.ann, "POST", `/v1/jobs/${jobId}/close`, body, randomUUID()), 200);
}

async function eraseCustomer(s: Shop, jobId: string) {
  const [job] = await db.admin`select customer_id from jobs.jobs where id = ${jobId}`;
  const body = { businessId: s.businessId };
  await expectStatus(
    await call(s.owner, "POST", `/v1/customers/${job?.customer_id}/erase`, body),
    200,
  );
}

const exampleLines = [
  { text: "Rekey cylinder", quantity: 2, unitCents: 4500 },
  { text: "Smart lock", quantity: 1, unitCents: 24900 },
  { text: "Install labor", quantity: 1, unitCents: 9500 },
];
const oneLine = (text: string, unitCents: number) => [
  { text, quantity: 1, unitCents, totalCents: unitCents },
];

const create = (
  s: Shop,
  who: Person,
  jobId: string,
  body: object = {},
  key: string = randomUUID(),
) => call(who, "POST", `/v1/jobs/${jobId}/invoices`, { businessId: s.businessId, ...body }, key);
const edit = (s: Shop, who: Person, id: string, body: object) =>
  call(who, "PATCH", `/v1/invoices/${id}`, { businessId: s.businessId, ...body });
const send = (
  s: Shop,
  who: Person,
  id: string,
  body: { paymentMethod?: string; updatedAt?: unknown } = {},
  key: string = randomUUID(),
) => call(who, "POST", `/v1/invoices/${id}/send`, { businessId: s.businessId, ...body }, key);
const revise = (s: Shop, who: Person, id: string, key: string = randomUUID()) =>
  call(who, "POST", `/v1/invoices/${id}/revise`, { businessId: s.businessId }, key);
const pay = (
  s: Shop,
  who: Person,
  id: string,
  paymentMethod = "cash",
  key: string = randomUUID(),
) => call(who, "POST", `/v1/invoices/${id}/pay`, { businessId: s.businessId, paymentMethod }, key);
const undo = (s: Shop, who: Person, id: string, key: string = randomUUID()) =>
  call(who, "POST", `/v1/invoices/${id}/undo-paid`, { businessId: s.businessId }, key);
const read = (s: Shop, who: Person, id: string) =>
  call(who, "GET", `/v1/invoices/${id}?businessId=${s.businessId}`);
const readForJob = (s: Shop, who: Person, jobId: string) =>
  call(who, "GET", `/v1/jobs/${jobId}/invoice?businessId=${s.businessId}`);

async function answer(response: Response, status = 200): Promise<Invoice> {
  await expectStatus(response, status);
  return ((await response.json()) as { invoice: Invoice }).invoice;
}

async function refused(response: Response, status: number, code: string) {
  await expectStatus(response, status);
  expect(((await response.json()) as ApiError).error.code).toBe(code);
}

/** A job with a draft that has the example lines and tax 825. */
async function draft(s: Shop, body: object = {}) {
  const jobId = await newJob(s);
  const invoice = await answer(
    await create(s, s.owner, jobId, { lines: exampleLines, taxBasisPoints: 825, ...body }),
    201,
  );
  return { jobId, invoice };
}

async function sent(s: Shop, body: object = {}) {
  const made = await draft(s, body);
  return { jobId: made.jobId, invoice: await answer(await send(s, s.owner, made.invoice.id)) };
}

/** Version 1 sent and a version 2 draft that fixes it. */
async function revised(s: Shop) {
  const { jobId, invoice: first } = await sent(s);
  const second = await answer(await revise(s, s.owner, first.id), 201);
  return { jobId, first, second };
}

async function estimateAnswer(response: Response, status = 200): Promise<Estimate> {
  await expectStatus(response, status);
  return ((await response.json()) as { estimate: Estimate }).estimate;
}

const estimateCall = (s: Shop, method: string, path: string, body: object = {}) =>
  call(s.owner, method, path, { businessId: s.businessId, ...body }, randomUUID());

/** The job's estimate, sent with the example lines and tax 825. Not approved yet. */
async function sentEstimate(s: Shop, jobId: string) {
  const made = await estimateAnswer(
    await estimateCall(s, "POST", `/v1/jobs/${jobId}/estimates`, {
      lines: exampleLines,
      taxBasisPoints: 825,
    }),
    201,
  );
  return estimateAnswer(await estimateCall(s, "POST", `/v1/estimates/${made.id}/send`));
}

/** An estimate on a spare job moved to this number, so the next one in the business is one up. */
async function spareEstimateNumbered(s: Shop, number: number) {
  const made = await estimateAnswer(
    await estimateCall(s, "POST", `/v1/jobs/${await newJob(s)}/estimates`),
    201,
  );
  await db.admin`update jobs.estimates set number = ${number} where id = ${made.id}`;
  return number;
}

const approve = (s: Shop, estimateId: string) =>
  db.admin`select jobs.decide_estimate(${s.businessId}, ${estimateId}, 'approved')`;

async function approvedEstimate(s: Shop, jobId: string) {
  const estimate = await sentEstimate(s, jobId);
  await approve(s, estimate.id);
  return estimate;
}

const countFor = async (s: Shop) => {
  const [row] = await db.admin<{ n: number }[]>`
    select count(*)::int as n from documents.invoices where business_id = ${s.businessId}`;
  return row?.n;
};

const sentEvents = async (s: Shop) => [
  ...(await db.admin`
    select business_id, payload from platform.outbox
     where name = 'InvoiceSent' and business_id = ${s.businessId}`),
];

/** Invoice emails waiting in the queue for this business. */
const queuedEmails = async (s: Shop) => {
  const [row] = await db.admin<{ n: number }[]>`
    select count(*)::int as n from platform.queue
     where business_id = ${s.businessId} and kind = 'documents.email_invoice'`;
  return row?.n;
};

/** The saved status, for an invoice the caller can no longer read. */
const statusOf = async (invoiceId: string) => {
  const [row] = await db.admin`select status from documents.invoices where id = ${invoiceId}`;
  return row?.status as string | undefined;
};

/** Who undid the paid mark last, and when. */
async function lastUndo(invoiceId: string) {
  const [row] = await db.admin<{ by: string | null; at: Date | null }[]>`
    select paid_undone_by as by, paid_undone_at as at from documents.invoices
     where id = ${invoiceId}`;
  return { by: row?.by ?? null, at: row?.at ?? null };
}

/** The owner becomes a tech of this job, so only a missing right can refuse them, not the own-job rule. */
async function ownerNowTechOf(s: Shop, jobId: string) {
  await db.admin.begin(async (tx) => {
    await tx`set local session_replication_role = replica`;
    await tx`update jobs.jobs set tech_id = ${s.owner.userId} where id = ${jobId}`;
    await tx`
      update identity.memberships m set role_id = ann.role_id
        from identity.memberships ann
       where m.business_id = ${s.businessId} and m.user_id = ${s.owner.userId}
         and ann.business_id = m.business_id and ann.user_id = ${s.ann.userId}`;
  });
}

/** The owner is removed from the business. */
async function ownerNowRemoved(s: Shop) {
  await db.admin.begin(async (tx) => {
    await tx`set local session_replication_role = replica`;
    await tx`
      update identity.memberships set active = false
       where business_id = ${s.businessId} and user_id = ${s.owner.userId}`;
  });
}

/** The job, every ledger row and every balance: what a paid mark must never touch. */
async function moneyOf(s: Shop, jobId: string) {
  const [job] = await db.admin`select to_jsonb(j) as row from jobs.jobs j where id = ${jobId}`;
  const entries = await db.admin`
    select to_jsonb(e) as row from ledger.entries e
     where business_id = ${s.businessId} order by id`;
  const balances = await expectStatus(
    await call(s.owner, "GET", `/v1/balances?businessId=${s.businessId}`),
    200,
  );
  return { job: job?.row, entries: [...entries], balances: await balances.json() };
}

const jobTypeName = async (jobId: string) => {
  const [row] = await db.admin<{ name: string }[]>`
    select t.name from jobs.job_types t join jobs.jobs j on j.job_type_id = t.id
     where j.id = ${jobId}`;
  return row?.name ?? "";
};

/** The business, the customer and the job get new details after the invoice was made. */
async function changeDetails(s: Shop, jobId: string) {
  await db.admin`
    update identity.businesses
       set name = 'New Name Locks', phone = '+15125550199', address_street = '9 Oak St',
           address_unit = null
     where id = ${s.businessId}`;
  await db.admin`
    update customers.customers set name = 'Carla Married', email = 'new@example.com'
     where id = (select customer_id from jobs.jobs where id = ${jobId})`;
  await db.admin`update jobs.jobs set address = '2 Pine St, Austin' where id = ${jobId}`;
}

const expectNow = (time: string | null) =>
  expect(Math.abs(Date.parse(time ?? "") - Date.now())).toBeLessThan(10_000);

describe("invoices: create and read", () => {
  it('Given an owner and a job, when they create an invoice with lines "Rekey cylinder" 2 x 4500, "Smart lock" 1 x 24900, "Install labor" 1 x 9500 and tax 825, then it answers 201 with status draft, version 1, subtotalCents 43400, taxCents 3581, totalCents 46981, and sentAt, paidAt, paymentMethod and sentTo null', async () => {
    const s = await shop();
    const jobId = await newJob(s);

    const response = await create(s, s.owner, jobId, { lines: exampleLines, taxBasisPoints: 825 });

    expect(await answer(response, 201)).toMatchObject({
      businessId: s.businessId,
      jobId,
      status: "draft",
      version: 1,
      previousVersionId: null,
      lines: [
        { text: "Rekey cylinder", quantity: 2, unitCents: 4500, totalCents: 9000 },
        { text: "Smart lock", quantity: 1, unitCents: 24_900, totalCents: 24_900 },
        { text: "Install labor", quantity: 1, unitCents: 9500, totalCents: 9500 },
      ],
      subtotalCents: 43_400,
      taxBasisPoints: 825,
      taxCents: 3581,
      totalCents: 46_981,
      sentAt: null,
      paidAt: null,
      paymentMethod: null,
      sentTo: null,
    });
  });

  it("Given a business with no invoices, when its first invoice is created, then its number is 1001; the next in that business (another job) is 1002, and another business's first is 1001 too", async () => {
    const s = await shop();
    const other = await shop();

    const first = await draft(s);
    const second = await draft(s);
    const elsewhere = await draft(other);

    expect([first, second, elsewhere].map((made) => made.invoice.number)).toEqual([
      1001, 1002, 1001,
    ]);
  });

  it("Given two invoices created at once in one business, when both save, then they get two different numbers", async () => {
    const s = await shop();
    const jobs = [await newJob(s), await newJob(s)] as const;
    const again = { ...s.owner, app: db.app({ db: db.openDb(2) }) };

    const answers = await Promise.all([create(s, s.owner, jobs[0]), create(s, again, jobs[1])]);

    const numbers = await Promise.all(answers.map(async (r) => (await answer(r, 201)).number));
    expect(numbers.sort()).toEqual([1001, 1002]);
  });

  it("Given a job with an approved estimate E-1007, when an invoice is created with no lines, then it has the estimate's lines and tax and estimateNumber 1007", async () => {
    const s = await shop();
    const spare = await spareEstimateNumbered(s, 1006);
    const jobId = await newJob(s);
    const estimate = await approvedEstimate(s, jobId);

    const response = await create(s, s.owner, jobId);

    expect([spare, estimate.number]).toEqual([1006, 1007]);
    expect(await answer(response, 201)).toMatchObject({
      number: 1001,
      estimateNumber: 1007,
      lines: estimate.lines,
      taxBasisPoints: 825,
      totalCents: 46_981,
    });
  });

  // Spec: agent-os/specs/2026-12-22-2100-estimate-by-hand
  it("Given a job whose estimate was approved by hand, when its invoice is created with no lines, then it copies that estimate's lines, rate and number", async () => {
    const s = await shop();
    const jobId = await newJob(s);
    const estimate = await estimateAnswer(
      await estimateCall(s, "POST", `/v1/jobs/${jobId}/estimates`, {
        lines: exampleLines,
        taxBasisPoints: 825,
      }),
      201,
    );
    await estimateAnswer(
      await estimateCall(s, "POST", `/v1/estimates/${estimate.id}/decide`, {
        decision: "approved",
        how: "phone",
        totalCents: estimate.totalCents,
      }),
    );

    const response = await create(s, s.owner, jobId);

    expect(await answer(response, 201)).toMatchObject({
      estimateNumber: estimate.number,
      lines: estimate.lines,
      taxBasisPoints: 825,
      totalCents: 46_981,
    });
  });

  it("Given a job with an approved version 1 and a draft version 2 of its estimate, when an invoice is created with no lines, then it copies version 1", async () => {
    const s = await shop();
    const jobId = await newJob(s);
    const first = await sentEstimate(s, jobId);
    const second = await estimateAnswer(
      await estimateCall(s, "POST", `/v1/estimates/${first.id}/revise`),
      201,
    );
    await estimateAnswer(
      await estimateCall(s, "PATCH", `/v1/estimates/${second.id}`, {
        lines: [{ text: "Cheaper", quantity: 1, unitCents: 100 }],
        taxBasisPoints: 0,
      }),
    );
    await approve(s, first.id);

    const response = await create(s, s.owner, jobId);

    expect(await answer(response, 201)).toMatchObject({
      estimateNumber: first.number,
      lines: first.lines,
      taxBasisPoints: 825,
      totalCents: 46_981,
    });
  });

  it("Given a job with an approved estimate, when an invoice is created with lines, then it has only those lines, the job's own rate (the estimate's, B718) and estimateNumber null; with only a tax given, it copies the lines and uses the given tax", async () => {
    const s = await shop();
    const withLines = await newJob(s);
    const withTax = await newJob(s);
    await approvedEstimate(s, withLines);
    const copied = await approvedEstimate(s, withTax);

    const own = await create(s, s.owner, withLines, {
      lines: [{ text: "Deadbolt", quantity: 1, unitCents: 5000 }],
    });
    const taxed = await create(s, s.owner, withTax, { taxBasisPoints: 1000 });

    expect(await answer(own, 201)).toMatchObject({
      lines: oneLine("Deadbolt", 5000),
      taxBasisPoints: 825,
      totalCents: 5413,
      estimateNumber: null,
    });
    expect(await answer(taxed, 201)).toMatchObject({
      lines: copied.lines,
      taxBasisPoints: 1000,
      taxCents: 4340,
      totalCents: 47_740,
      estimateNumber: copied.number,
    });
  });

  it("Given a done job with no approved estimate, when an invoice is created with no lines, then it has one line: the job type's name, quantity 1, the job's amount", async () => {
    const s = await shop();
    const jobId = await newJob(s, { quotedPriceCents: 15_000 });
    await endJob(s, jobId, "done");

    const response = await create(s, s.owner, jobId);

    expect(await answer(response, 201)).toMatchObject({
      lines: oneLine(await jobTypeName(jobId), 20_000),
      taxBasisPoints: 0,
      totalCents: 20_000,
      estimateNumber: null,
    });
  });

  it("Given a done job with an approved estimate, when an invoice is created with no lines, then it copies the estimate only when its price and rate are what was charged; else it has one line: the job type's name at that price, with the rate charged and estimateNumber null", async () => {
    const s = await shop();
    const same = await newJob(s);
    const untaxed = await newJob(s);
    const cheaper = await newJob(s);
    const estimate = await approvedEstimate(s, same);
    await approvedEstimate(s, untaxed);
    await approvedEstimate(s, cheaper);
    // The estimate's price before tax; the job has its rate (B718).
    await endJob(s, same, "done", 43_400, { taxBasisPoints: 825 });
    await endJob(s, untaxed, "done", 43_400);
    await endJob(s, cheaper, "done", 40_000, { taxBasisPoints: 825 });

    const copied = await create(s, s.owner, same);
    const noTax = await create(s, s.owner, untaxed);
    const lower = await create(s, s.owner, cheaper);

    expect(await answer(copied, 201)).toMatchObject({
      lines: estimate.lines,
      taxBasisPoints: 825,
      totalCents: 46_981,
      estimateNumber: estimate.number,
    });
    expect(await answer(noTax, 201)).toMatchObject({
      lines: oneLine(await jobTypeName(untaxed), 43_400),
      taxBasisPoints: 0,
      totalCents: 43_400,
      estimateNumber: null,
    });
    expect(await answer(lower, 201)).toMatchObject({
      lines: oneLine(await jobTypeName(cheaper), 40_000),
      taxBasisPoints: 825,
      totalCents: 43_300,
      estimateNumber: null,
    });
  });

  it("Given an open job with a quoted price and no approved estimate, when an invoice is created with no lines, then its one line has the quoted price; with no quoted price, lines is empty and totals are 0", async () => {
    const s = await shop();
    const quoted = await newJob(s, { quotedPriceCents: 15_000 });
    // An estimate that is only sent is no agreed price: it is not copied.
    await sentEstimate(s, quoted);
    const bare = await newJob(s);

    const priced = await create(s, s.owner, quoted);
    const empty = await create(s, s.owner, bare);

    expect(await answer(priced, 201)).toMatchObject({
      lines: oneLine(await jobTypeName(quoted), 15_000),
      totalCents: 15_000,
      estimateNumber: null,
    });
    expect(await answer(empty, 201)).toMatchObject({
      lines: [],
      subtotalCents: 0,
      taxCents: 0,
      totalCents: 0,
    });
  });

  it("Given a job with an approved estimate, when an invoice is created with an empty list of lines, then it is an empty draft: no lines are copied, the rate is the job's (B718) and estimateNumber null", async () => {
    const s = await shop();
    const jobId = await newJob(s);
    await approvedEstimate(s, jobId);

    const response = await create(s, s.owner, jobId, { lines: [] });

    expect(await answer(response, 201)).toMatchObject({
      status: "draft",
      lines: [],
      taxBasisPoints: 825,
      totalCents: 0,
      estimateNumber: null,
    });
  });

  it("Given a job that has an invoice, when another invoice is created for it, then it answers 409 invoice_exists", async () => {
    const s = await shop();
    const { jobId } = await draft(s);

    const response = await create(s, s.owner, jobId);

    await refused(response, 409, "invoice_exists");
    expect(await countFor(s)).toBe(1);
  });

  it("Given a canceled job, when an invoice is created, edited, sent or revised on it, then it answers 409 job_canceled; a deleted job answers 404", async () => {
    const s = await shop();
    const cases = [
      { end: "canceled", status: 409, code: "job_canceled" },
      { end: "deleted", status: 404, code: "not_found" },
    ] as const;

    for (const { end, status, code } of cases) {
      const drafted = await draft(s);
      const mailed = await sent(s);
      const bare = await newJob(s);
      for (const jobId of [drafted.jobId, mailed.jobId, bare]) await endJob(s, jobId, end);

      const answers = [
        await create(s, s.owner, bare),
        await edit(s, s.owner, drafted.invoice.id, { note: "Late" }),
        await send(s, s.owner, drafted.invoice.id),
        await revise(s, s.owner, mailed.invoice.id),
      ];

      for (const response of answers) await refused(response, status, code);
    }
  });

  it("Given an invoice, when getJobInvoice is called, then it answers its newest version; a job with no invoice answers 404", async () => {
    const s = await shop();
    const { jobId, second } = await revised(s);
    const bare = await newJob(s);

    const newest = await readForJob(s, s.owner, jobId);
    const none = await readForJob(s, s.owner, bare);

    expect(await answer(newest)).toEqual(second);
    await refused(none, 404, "not_found");
  });

  it("Given version 1 is paid and a version 2 draft exists, when getJobInvoice is called, then it answers version 1", async () => {
    const s = await shop();
    const { jobId, first } = await revised(s);
    const paid = await answer(await pay(s, s.owner, first.id));

    const response = await readForJob(s, s.owner, jobId);

    expect(await answer(response)).toEqual(paid);
    expect(paid).toMatchObject({ id: first.id, status: "paid" });
  });

  it("Given a version 2, when getInvoice is called with version 1's id, then it answers version 1 as it was, and version 2's previousVersionId is version 1's id", async () => {
    const s = await shop();
    const { first, second } = await revised(s);
    await answer(await edit(s, s.owner, second.id, { taxBasisPoints: 0, note: "Cheaper" }));

    const response = await read(s, s.owner, first.id);

    expect(await answer(response)).toEqual(first);
    expect(second.previousVersionId).toBe(first.id);
  });

  it("Given a draft, when it is read, then from has the business's name, phone and address and billTo the customer's name and job address, as they are now", async () => {
    const s = await shop();
    const { jobId, invoice } = await draft(s);

    const before = await answer(await read(s, s.owner, invoice.id));
    await changeDetails(s, jobId);
    const after = await answer(await read(s, s.owner, invoice.id));

    expect(before.from).toEqual(shopDetails);
    expect(before.billTo).toEqual({ name: "Carla Customer", address: "1 Main St, Austin" });
    expect(after.from).toEqual({
      name: "New Name Locks",
      phone: "+15125550199",
      address: { ...shopDetails.address, street: "9 Oak St", unit: null },
    });
    expect(after.billTo).toEqual({ name: "Carla Married", address: "2 Pine St, Austin" });
  });
});

describe("invoices: money", () => {
  it("Given a subtotal of 1000 and tax 825, when totals are worked out, then taxCents is 83 (82.5 rounds up); tax 0 gives taxCents 0", async () => {
    const s = await shop();
    const lines = [{ text: "Work", quantity: 1, unitCents: 1000 }];

    const taxed = (await draft(s, { lines, taxBasisPoints: 825 })).invoice;
    const untaxed = (await draft(s, { lines, taxBasisPoints: 0 })).invoice;

    expect([taxed.taxCents, taxed.totalCents]).toEqual([83, 1083]);
    expect([untaxed.taxCents, untaxed.totalCents]).toEqual([0, 1000]);
  });

  it("Given a line of 0 cents, when the invoice saves, then it saves and that line totals 0", async () => {
    const s = await shop();

    const { invoice } = await draft(s, {
      lines: [{ text: "Free check", quantity: 5, unitCents: 0 }],
    });

    expect(invoice.lines).toEqual([
      { text: "Free check", quantity: 5, unitCents: 0, totalCents: 0 },
    ]);
    expect(invoice.totalCents).toBe(0);
  });

  it("Given a total with tax above MAX_QUOTED_PRICE_CENTS, when it is created or edited, then it answers 422 total_too_large and nothing is saved", async () => {
    const s = await shop();
    const jobId = await newJob(s);
    const atCap = [{ text: "Safe", quantity: 1, unitCents: MAX_QUOTED_PRICE_CENTS }];
    const made = await draft(s);

    const created = await create(s, s.owner, jobId, { lines: atCap, taxBasisPoints: 1 });
    const edited = await edit(s, s.owner, made.invoice.id, { lines: atCap });

    await refused(created, 422, "total_too_large");
    await refused(edited, 422, "total_too_large");
    expect(await countFor(s)).toBe(1);
    expect(await answer(await read(s, s.owner, made.invoice.id))).toEqual(made.invoice);
  });

  it("Given 51 lines, a quantity of 0 or 1000, a negative price, a fraction of a cent, tax above 10000, a line text empty or over 200 chars, or a note over 1000 chars, when it is sent, then it answers 400 validation_failed", async () => {
    const s = await shop();
    const jobId = await newJob(s);
    const { invoice } = await draft(s);
    const line = { text: "Rekey", quantity: 1, unitCents: 100 };
    const bad: object[] = [
      { lines: Array.from({ length: 51 }, () => line) },
      { lines: [{ ...line, quantity: 0 }] },
      { lines: [{ ...line, quantity: 1000 }] },
      { lines: [{ ...line, unitCents: -1 }] },
      { lines: [{ ...line, unitCents: 1.5 }] },
      { taxBasisPoints: 10_001 },
      { lines: [{ ...line, text: "  " }] },
      { lines: [{ ...line, text: "a".repeat(201) }] },
      { note: "n".repeat(1001) },
    ];

    const answers = [];
    for (const body of bad) {
      answers.push(await create(s, s.owner, jobId, body));
      answers.push(await edit(s, s.owner, invoice.id, body));
    }

    for (const response of answers) await refused(response, 400, "validation_failed");
    expect(await countFor(s)).toBe(1);
    expect(await answer(await read(s, s.owner, invoice.id))).toEqual(invoice);
  });
});

describe("invoices: edit a draft", () => {
  it("Given a draft, when it is edited with new lines, then every old line is replaced and the totals are worked out again", async () => {
    const s = await shop();
    const { invoice } = await draft(s);

    const response = await edit(s, s.owner, invoice.id, {
      lines: [{ text: "Deadbolt", quantity: 2, unitCents: 1000 }],
    });

    const after = await answer(response);
    expect(after.lines).toEqual([
      { text: "Deadbolt", quantity: 2, unitCents: 1000, totalCents: 2000 },
    ]);
    expect([after.subtotalCents, after.taxCents, after.totalCents]).toEqual([2000, 165, 2165]);
    expect(await answer(await read(s, s.owner, invoice.id))).toEqual(after);
  });

  it("Given a draft, when only the note or tax is edited, then the lines stay; an empty note clears it", async () => {
    const s = await shop();
    const { invoice } = await draft(s);

    const noted = await answer(await edit(s, s.owner, invoice.id, { note: "Thank you" }));
    const taxed = await answer(await edit(s, s.owner, invoice.id, { taxBasisPoints: 0 }));
    const cleared = await answer(await edit(s, s.owner, invoice.id, { note: "" }));

    for (const after of [noted, taxed, cleared]) expect(after.lines).toEqual(invoice.lines);
    expect(noted).toMatchObject({ note: "Thank you", totalCents: 46_981 });
    expect(taxed).toMatchObject({ note: "Thank you", taxCents: 0, totalCents: 43_400 });
    expect(cleared.note).toBeNull();
  });

  it("Given a sent, paid or replaced invoice, when it is edited, then it answers 409 invoice_frozen and nothing changes", async () => {
    const s = await shop();
    const stillSent = (await sent(s)).invoice;
    const paid = (await sent(s)).invoice;
    await answer(await pay(s, s.owner, paid.id));
    const { first: replaced, second } = await revised(s);
    await answer(await send(s, s.owner, second.id));

    for (const { id } of [stillSent, paid, replaced]) {
      const before = await answer(await read(s, s.owner, id));

      const response = await edit(s, s.owner, id, { note: "Changed", lines: [] });

      await refused(response, 409, "invoice_frozen");
      expect(await answer(await read(s, s.owner, id))).toEqual(before);
    }
  });
});

describe("invoices: send (frozen)", () => {
  it("Given a draft with lines and a customer with an email, when it is sent, then it answers 200 with status sent, sentAt now, paidAt null and, for the owner, sentTo the customer's email", async () => {
    const s = await shop();
    const { invoice } = await draft(s);

    const response = await send(s, s.owner, invoice.id);

    const after = await answer(response);
    expect(after).toMatchObject({
      status: "sent",
      paidAt: null,
      paymentMethod: null,
      sentTo: "carla@example.com",
      from: shopDetails,
      billTo: { name: "Carla Customer", address: "1 Main St, Austin" },
    });
    expectNow(after.sentAt);
  });

  it("Given a draft, when it is sent with paymentMethod cash, then it is paid with paidAt equal to sentAt and paymentMethod cash", async () => {
    const s = await shop();
    const { invoice } = await draft(s);

    const response = await send(s, s.owner, invoice.id, { paymentMethod: "cash" });

    const after = await answer(response);
    expect(after).toMatchObject({ status: "paid", paymentMethod: "cash" });
    expectNow(after.sentAt);
    expect(after.paidAt).toBe(after.sentAt);
  });

  it("Given a send, when it commits, then one InvoiceSent outbox row with the business and payload {invoiceId} is written in the same transaction", async () => {
    const s = await shop();
    const { invoice } = await draft(s);
    // The event cannot be written: the send must not stand on its own.
    await db.admin.unsafe(`
      create function platform.refuse_invoice_sent() returns trigger language plpgsql as
        $$ begin raise exception 'no event'; end $$;
      create trigger refuse_invoice_sent before insert on platform.outbox for each row
        when (new.name = 'InvoiceSent') execute function platform.refuse_invoice_sent();`);
    const failed = await send(s, s.owner, invoice.id);
    await db.admin.unsafe(`
      drop trigger refuse_invoice_sent on platform.outbox;
      drop function platform.refuse_invoice_sent();`);
    const stayed = await answer(await read(s, s.owner, invoice.id));

    const response = await send(s, s.owner, invoice.id);

    expect(failed.status).toBe(500);
    expect(stayed.status).toBe("draft");
    await expectStatus(response, 200);
    expect(await sentEvents(s)).toEqual([
      { business_id: s.businessId, payload: { invoiceId: invoice.id } },
    ]);
  });

  it("Given a draft with no lines, when it is sent, then it answers 422 no_lines; no customer email answers 422 no_customer_email; no business address answers 422 no_business_address; each time it stays a draft", async () => {
    const s = await shop();
    const noLines = await answer(await create(s, s.owner, await newJob(s)), 201);
    const noEmail = await answer(
      await create(s, s.owner, await newJob(s, { email: null }), { lines: exampleLines }),
      201,
    );
    const bare = await shop();
    await db.admin`
      update identity.businesses
         set address_street = null, address_unit = null, address_city = null,
             address_region = null, address_postal_code = null, address_country = null
       where id = ${bare.businessId}`;
    const noAddress = (await draft(bare)).invoice;
    const cases = [
      { at: s, invoice: noLines, code: "no_lines" },
      { at: s, invoice: noEmail, code: "no_customer_email" },
      { at: bare, invoice: noAddress, code: "no_business_address" },
    ];

    for (const { at, invoice, code } of cases) {
      const response = await send(at, at.owner, invoice.id);

      await refused(response, 422, code);
      expect((await answer(await read(at, at.owner, invoice.id))).status).toBe("draft");
      expect(await sentEvents(at)).toEqual([]);
    }
  });

  it("Given a sent invoice, when it is sent again with a new key, then it answers 409 invoice_frozen; with the same Idempotency-Key it answers the first answer and writes no second event", async () => {
    const s = await shop();
    const { invoice } = await draft(s);
    const key = randomUUID();
    const first = await answer(await send(s, s.owner, invoice.id, {}, key));

    const newKey = await send(s, s.owner, invoice.id);
    const sameKey = await send(s, s.owner, invoice.id, {}, key);

    await refused(newKey, 409, "invoice_frozen");
    expect(await answer(sameKey)).toEqual(first);
    expect(await sentEvents(s)).toHaveLength(1);
  });

  it("Given a sent invoice, when the business's name or address or the customer's name, email or job address changes, then from, billTo and sentTo stay as they were at the send", async () => {
    const s = await shop();
    const { jobId, invoice } = await sent(s);
    await changeDetails(s, jobId);

    const response = await read(s, s.owner, invoice.id);

    expect(await answer(response)).toEqual(invoice);
    expect(invoice).toMatchObject({
      from: shopDetails,
      billTo: { name: "Carla Customer", address: "1 Main St, Austin" },
      sentTo: "carla@example.com",
    });
  });
});

describe("invoices: revise (new version)", () => {
  it("Given a sent invoice, when it is revised, then it answers 201 with a draft of the same number, version 2, previousVersionId the sent one and a copy of its lines, tax, note and estimateNumber; the sent one stays sent", async () => {
    const s = await shop();
    const jobId = await newJob(s);
    const estimate = await approvedEstimate(s, jobId);
    const made = await answer(await create(s, s.owner, jobId, { note: "Thank you" }), 201);
    const invoice = await answer(await send(s, s.owner, made.id));

    const response = await revise(s, s.owner, invoice.id);

    const next = await answer(response, 201);
    expect(next.id).not.toBe(invoice.id);
    expect(next).toMatchObject({
      status: "draft",
      number: invoice.number,
      version: 2,
      previousVersionId: invoice.id,
      lines: estimate.lines,
      taxBasisPoints: 825,
      note: "Thank you",
      estimateNumber: estimate.number,
      totalCents: 46_981,
      sentAt: null,
      sentTo: null,
    });
    expect((await answer(await read(s, s.owner, invoice.id))).status).toBe("sent");
  });

  it("Given a version 2 draft, when it is sent, then version 1 becomes replaced and version 2 is sent", async () => {
    const s = await shop();
    const { first, second } = await revised(s);

    const response = await send(s, s.owner, second.id);

    expect((await answer(response)).status).toBe("sent");
    expect((await answer(await read(s, s.owner, first.id))).status).toBe("replaced");
  });

  it("Given a draft, when it is revised, then it answers 409 invoice_draft", async () => {
    const s = await shop();
    const { invoice } = await draft(s);

    const response = await revise(s, s.owner, invoice.id);

    await refused(response, 409, "invoice_draft");
  });

  it("Given version 1 when version 2 exists, when version 1 is revised, then it answers 409 not_newest", async () => {
    const s = await shop();
    const { first } = await revised(s);

    const response = await revise(s, s.owner, first.id);

    await refused(response, 409, "not_newest");
    expect(await countFor(s)).toBe(2);
  });
});

describe("invoices: paid by hand", () => {
  it("Given a sent invoice, when it is marked paid with check, then it answers 200 with status paid, paidAt now and paymentMethod check, and its lines and totals do not change", async () => {
    const s = await shop();
    const { invoice } = await sent(s);

    const response = await pay(s, s.owner, invoice.id, "check");

    const after = await answer(response);
    expect(after).toEqual({
      ...invoice,
      status: "paid",
      paymentMethod: "check",
      paidAt: expect.any(String),
      updatedAt: expect.any(String),
    });
    expectNow(after.paidAt);
  });

  it("Given a done job with a sent invoice, when the invoice is marked paid, then no ledger row is added and the job's amount, payment method, shares and the tech's balance stay the same", async () => {
    const s = await shop();
    const jobId = await newJob(s);
    await endJob(s, jobId, "done");
    const made = await answer(await create(s, s.owner, jobId, { lines: exampleLines }), 201);
    await answer(await send(s, s.owner, made.id));
    const before = await moneyOf(s, jobId);

    const response = await pay(s, s.owner, made.id, "check");

    expect((await answer(response)).status).toBe("paid");
    expect(before.entries).not.toHaveLength(0);
    expect(before.job).toMatchObject({ amount_cents: 20_000, payment_method: "cash" });
    expect(await moneyOf(s, jobId)).toEqual(before);
  });

  it("Given a draft, when it is marked paid, then it answers 409 invoice_draft; a replaced version answers 409 invoice_replaced; a paid one answers 409 invoice_paid", async () => {
    const s = await shop();
    const drafted = (await draft(s)).invoice;
    const { first: replaced, second } = await revised(s);
    await answer(await send(s, s.owner, second.id));
    const paid = (await sent(s)).invoice;
    await answer(await pay(s, s.owner, paid.id, "check"));

    const answers = {
      invoice_draft: await pay(s, s.owner, drafted.id),
      invoice_replaced: await pay(s, s.owner, replaced.id),
      invoice_paid: await pay(s, s.owner, paid.id),
    };

    for (const [code, response] of Object.entries(answers)) await refused(response, 409, code);
    expect((await answer(await read(s, s.owner, paid.id))).paymentMethod).toBe("check");
  });

  it("Given version 1 paid while a version 2 draft exists, when version 2 is edited, sent or revised, then it answers 409 invoice_paid", async () => {
    const s = await shop();
    const { first, second } = await revised(s);
    await answer(await pay(s, s.owner, first.id));

    const answers = [
      await edit(s, s.owner, second.id, { lines: [] }),
      await send(s, s.owner, second.id),
      await revise(s, s.owner, second.id),
    ];

    for (const response of answers) await refused(response, 409, "invoice_paid");
    expect(await answer(await read(s, s.owner, second.id))).toEqual(second);
    expect((await answer(await read(s, s.owner, first.id))).status).toBe("paid");
  });

  it("Given version 1 paid while a version 2 draft exists, when version 2 is marked paid, then it answers 409 invoice_paid and stays a draft", async () => {
    const s = await shop();
    const { first, second } = await revised(s);
    await answer(await pay(s, s.owner, first.id));

    const response = await pay(s, s.owner, second.id);

    await refused(response, 409, "invoice_paid");
    expect(await answer(await read(s, s.owner, second.id))).toEqual(second);
  });

  it("Given a paid invoice, when it is revised, then it answers 409 invoice_paid", async () => {
    const s = await shop();
    const { invoice } = await sent(s);
    await answer(await pay(s, s.owner, invoice.id));

    const response = await revise(s, s.owner, invoice.id);

    await refused(response, 409, "invoice_paid");
    expect(await countFor(s)).toBe(1);
  });

  it("Given an invoice marked paid and a version 2 of it sent at the same time, when both finish, then exactly one succeeds", async () => {
    const s = await shop();
    const again = { ...s.owner, app: db.app({ db: db.openDb(2) }) };

    for (let round = 0; round < 3; round++) {
      const { first, second } = await revised(s);

      const [paid, mailed] = await Promise.all([
        pay(s, s.owner, first.id),
        send(s, again, second.id),
      ]);

      const after = [
        (await answer(await read(s, s.owner, first.id))).status,
        (await answer(await read(s, s.owner, second.id))).status,
      ];
      if (paid.status === 200) {
        await refused(mailed, 409, "invoice_paid");
        expect(after).toEqual(["paid", "draft"]);
      } else {
        await refused(paid, 409, "invoice_replaced");
        await expectStatus(mailed, 200);
        expect(after).toEqual(["replaced", "sent"]);
      }
    }
  });

  it("Given a job canceled after its invoice was sent, when the invoice is marked paid, then it works", async () => {
    const s = await shop();
    const { jobId, invoice } = await sent(s);
    await endJob(s, jobId, "canceled");

    const response = await pay(s, s.owner, invoice.id);

    expect((await answer(response)).status).toBe("paid");
  });
});

// Spec: agent-os/specs/2026-12-23-0002-undo-invoice-paid
describe("invoices: undo paid", () => {
  it("Given a sent invoice marked paid, when the owner undoes it, then it answers 200 with status sent, paidAt and paymentMethod null, and its number, version, lines, totals, billTo and sentAt do not change", async () => {
    const s = await shop();
    const { invoice } = await sent(s, { note: "Thank you" });
    await answer(await pay(s, s.owner, invoice.id, "check"));

    const response = await undo(s, s.owner, invoice.id);

    const after = await answer(response);
    expect(after).toEqual({ ...invoice, updatedAt: expect.any(String) });
    expect(after).toMatchObject({ status: "sent", paidAt: null, paymentMethod: null });
    expect(await answer(await read(s, s.owner, invoice.id))).toEqual(after);
  });

  it("Given an invoice a tech marked paid, when the owner undoes it, then it works, also after that tech left or was erased", async () => {
    const paidByAnn = async () => {
      const s = await shop();
      const jobId = await newJob(s);
      await endJob(s, jobId, "done");
      const made = await answer(await create(s, s.ann, jobId, { lines: exampleLines }), 201);
      await answer(await send(s, s.ann, made.id));
      await answer(await pay(s, s.ann, made.id));
      return { s, id: made.id };
    };
    const [working, left, erased] = [await paidByAnn(), await paidByAnn(), await paidByAnn()];
    await db.admin`
      update identity.memberships set active = false
       where user_id = ${left.s.ann.userId} and business_id = ${left.s.businessId}`;
    await expectStatus(
      await call(erased.s.owner, "POST", "/v1/members/erase", {
        businessId: erased.s.businessId,
        userId: erased.s.ann.userId,
      }),
      200,
    );

    for (const { s, id } of [working, left, erased]) {
      const response = await undo(s, s.owner, id);

      expect(await answer(response)).toMatchObject({ status: "sent", paidAt: null });
    }
  });

  it("Given a done job with a paid invoice, when the paid mark is undone, then no ledger row is added and the job's amount, payment method, shares and the tech's balance stay the same", async () => {
    const s = await shop();
    const jobId = await newJob(s);
    await endJob(s, jobId, "done");
    const made = await answer(await create(s, s.owner, jobId, { lines: exampleLines }), 201);
    await answer(await send(s, s.owner, made.id, { paymentMethod: "check" }));
    const before = await moneyOf(s, jobId);

    const response = await undo(s, s.owner, made.id);

    expect((await answer(response)).status).toBe("sent");
    expect(before.entries).not.toHaveLength(0);
    expect(before.job).toMatchObject({ amount_cents: 20_000, payment_method: "cash" });
    expect(await moneyOf(s, jobId)).toEqual(before);
  });

  it("Given an undo, when it is saved, then no email is queued and no outbox event is written", async () => {
    const s = await shop();
    const { invoice } = await sent(s);
    await answer(await pay(s, s.owner, invoice.id));
    const written = async () => {
      const [row] = await db.admin`
        select (select count(*)::int from platform.queue where business_id = ${s.businessId}) as queued,
               (select count(*)::int from platform.outbox where business_id = ${s.businessId}) as events`;
      return { ...row };
    };
    const before = await written();

    const response = await undo(s, s.owner, invoice.id);

    await expectStatus(response, 200);
    expect(await written()).toEqual(before);
  });

  it("Given a draft, a sent or a replaced invoice, when its paid mark is undone, then it answers 409 invoice_not_paid and nothing changes", async () => {
    const s = await shop();
    const drafted = (await draft(s)).invoice;
    const stillSent = (await sent(s)).invoice;
    const { first: replaced, second } = await revised(s);
    await answer(await send(s, s.owner, second.id));

    for (const { id } of [drafted, stillSent, replaced]) {
      const before = await answer(await read(s, s.owner, id));

      const response = await undo(s, s.owner, id);

      await refused(response, 409, "invoice_not_paid");
      expect(await answer(await read(s, s.owner, id))).toEqual(before);
    }
  });

  it("Given a paid invoice of a job canceled after the send, when it is undone, then it works; a deleted job answers 404", async () => {
    const s = await shop();
    const canceled = await sent(s);
    await endJob(s, canceled.jobId, "canceled");
    await answer(await pay(s, s.owner, canceled.invoice.id));
    const deleted = await sent(s);
    await answer(await pay(s, s.owner, deleted.invoice.id));
    await endJob(s, deleted.jobId, "deleted");

    const ofCanceled = await undo(s, s.owner, canceled.invoice.id);
    const ofDeleted = await undo(s, s.owner, deleted.invoice.id);

    expect((await answer(ofCanceled)).status).toBe("sent");
    await refused(ofDeleted, 404, "not_found");
    expect(await statusOf(deleted.invoice.id)).toBe("paid");
  });

  it("Given a paid invoice whose customer was erased, when it is undone, then it works, billTo, note and sentTo stay null, and it can be marked paid again", async () => {
    const s = await shop();
    const { jobId, invoice } = await sent(s, { note: "For Carla" });
    await answer(await pay(s, s.owner, invoice.id));
    await endJob(s, jobId, "canceled");
    await eraseCustomer(s, jobId);

    const undone = await answer(await undo(s, s.owner, invoice.id));
    const paidAgain = await answer(await pay(s, s.owner, invoice.id, "check"));

    const erased = { billTo: null, note: null, sentTo: null };
    expect(undone).toMatchObject({ ...erased, status: "sent", paidAt: null });
    expect(paidAgain).toMatchObject({ ...erased, status: "paid", paymentMethod: "check" });
  });
});

describe("invoices: after an undo", () => {
  it("Given an undone invoice, when it is marked paid again with another method, then it is paid with the new paidAt and method, and the last undo stays on the row", async () => {
    const s = await shop();
    const { invoice } = await sent(s);
    const first = await answer(await pay(s, s.owner, invoice.id, "cash"));
    await answer(await undo(s, s.owner, invoice.id));
    const undone = await lastUndo(invoice.id);

    const response = await pay(s, s.owner, invoice.id, "check");

    const after = await answer(response);
    expect(after).toMatchObject({ status: "paid", paymentMethod: "check" });
    expect(Date.parse(after.paidAt ?? "")).toBeGreaterThan(Date.parse(first.paidAt ?? ""));
    expect(undone.by).toBe(s.owner.userId);
    expect(await lastUndo(invoice.id)).toEqual(undone);
  });

  it("Given an invoice undone and marked paid again, when it is undone again, then it works and paid_undone_at is the time of the second undo", async () => {
    const s = await shop();
    const { invoice } = await sent(s);
    await answer(await pay(s, s.owner, invoice.id));
    await answer(await undo(s, s.owner, invoice.id));
    const paidAgain = await answer(await pay(s, s.owner, invoice.id));

    const response = await undo(s, s.owner, invoice.id);

    expect(await answer(response)).toMatchObject({ status: "sent", paidAt: null });
    const { at } = await lastUndo(invoice.id);
    expect(at?.getTime()).toBeGreaterThanOrEqual(Date.parse(paidAgain.paidAt ?? ""));
    expectNow(at?.toISOString() ?? null);
  });

  it("Given an undone invoice, when it is revised and version 2 is sent, then version 1 becomes replaced", async () => {
    const s = await shop();
    const { invoice } = await sent(s);
    await answer(await pay(s, s.owner, invoice.id));
    await answer(await undo(s, s.owner, invoice.id));

    const second = await answer(await revise(s, s.owner, invoice.id), 201);
    const mailed = await answer(await send(s, s.owner, second.id));

    expect(mailed).toMatchObject({ status: "sent", version: 2, previousVersionId: invoice.id });
    expect((await answer(await read(s, s.owner, invoice.id))).status).toBe("replaced");
  });

  it("Given version 1 paid while a version 2 draft exists, when version 1 is undone, then getJobInvoice answers version 2, and version 2 can be edited and sent", async () => {
    const s = await shop();
    const { jobId, first, second } = await revised(s);
    await answer(await pay(s, s.owner, first.id));
    const whilePaid = await answer(await readForJob(s, s.owner, jobId));

    await answer(await undo(s, s.owner, first.id));

    expect(whilePaid.id).toBe(first.id);
    expect((await answer(await readForJob(s, s.owner, jobId))).id).toBe(second.id);
    const edited = await answer(await edit(s, s.owner, second.id, { note: "Fixed" }));
    expect(edited.note).toBe("Fixed");
    expect((await answer(await send(s, s.owner, second.id))).status).toBe("sent");
  });
});

describe("invoices: undo paid, repeats and races", () => {
  it("Given an undo, when it comes again with the same Idempotency-Key, then it answers the invoice as it is now and changes nothing, also when it was marked paid again in between; with another body it answers 409 idempotency_key_reused", async () => {
    const s = await shop();
    const { invoice } = await sent(s);
    const other = (await sent(s)).invoice;
    await answer(await pay(s, s.owner, invoice.id));
    const paidOther = await answer(await pay(s, s.owner, other.id));
    const key = randomUUID();
    const first = await answer(await undo(s, s.owner, invoice.id, key));

    const repeat = await answer(await undo(s, s.owner, invoice.id, key));
    const paidAgain = await answer(await pay(s, s.owner, invoice.id, "check"));
    const late = await answer(await undo(s, s.owner, invoice.id, key));
    const reused = await undo(s, s.owner, other.id, key);

    expect(first.status).toBe("sent");
    expect(repeat).toEqual(first);
    expect(paidAgain.status).toBe("paid");
    expect(late).toEqual(paidAgain);
    expect(await answer(await read(s, s.owner, invoice.id))).toEqual(paidAgain);
    await refused(reused, 409, "idempotency_key_reused");
    expect(await answer(await read(s, s.owner, other.id))).toEqual(paidOther);
  });

  it("Given an undone invoice, when the old payInvoice request comes again with its key, then it answers the invoice as it is now, unpaid", async () => {
    const s = await shop();
    const { invoice } = await sent(s);
    const payKey = randomUUID();
    await answer(await pay(s, s.owner, invoice.id, "cash", payKey));
    const undone = await answer(await undo(s, s.owner, invoice.id));

    const response = await pay(s, s.owner, invoice.id, "cash", payKey);

    expect(await answer(response)).toEqual(undone);
    expect(undone).toMatchObject({ status: "sent", paidAt: null, paymentMethod: null });
    expect(await answer(await read(s, s.owner, invoice.id))).toEqual(undone);
  });

  it("Given two undos of one invoice at once with different keys, when both finish, then one works and the other answers 409 invoice_not_paid", async () => {
    const s = await shop();
    const again = { ...s.owner, app: db.app({ db: db.openDb(2) }) };
    const { jobId, invoice } = await sent(s);
    await answer(await pay(s, s.owner, invoice.id));

    const [first, second] = await inOrderAtJobRow(db.admin, jobId, [
      () => undo(s, s.owner, invoice.id),
      () => undo(s, again, invoice.id),
    ]);

    expect((await answer(first as Response)).status).toBe("sent");
    await refused(second as Response, 409, "invoice_not_paid");
    expect((await answer(await read(s, s.owner, invoice.id))).status).toBe("sent");
  });
});

describe("invoices: undo paid, permissions", () => {
  it("Given a tech assigned to the job, when they undo a paid mark, also their own, then they get 403 permission_denied and it stays paid", async () => {
    const s = await shop();
    const byOwner = await sent(s);
    const byAnn = await sent(s);
    await assign(s, byOwner.jobId);
    await assign(s, byAnn.jobId);
    await answer(await pay(s, s.owner, byOwner.invoice.id));
    await answer(await pay(s, s.ann, byAnn.invoice.id));

    for (const { invoice } of [byOwner, byAnn]) {
      const response = await undo(s, s.ann, invoice.id);

      await refused(response, 403, "permission_denied");
      expect(await statusOf(invoice.id)).toBe("paid");
    }
  });

  it("Given an owner whose rights were taken away after their token was issued, when they undo a paid mark, then a tech now gets 403 and a removed person 404, and it stays paid", async () => {
    const s = await shop();
    const { jobId, invoice } = await sent(s);
    await answer(await pay(s, s.owner, invoice.id));
    await ownerNowTechOf(s, jobId);

    const asTech = await undo(s, s.owner, invoice.id);
    await ownerNowRemoved(s);
    const removed = await undo(s, s.owner, invoice.id);

    await refused(asTech, 403, "permission_denied");
    await refused(removed, 404, "not_found");
    expect(await statusOf(invoice.id)).toBe("paid");
  });

  it("Given an owner whose rights were taken away after an undo, when the undo comes again with the same Idempotency-Key, then a tech now gets 403 and a removed person 404", async () => {
    const s = await shop();
    const { jobId, invoice } = await sent(s);
    await answer(await pay(s, s.owner, invoice.id));
    const key = randomUUID();
    await answer(await undo(s, s.owner, invoice.id, key));
    await ownerNowTechOf(s, jobId);

    const asTech = await undo(s, s.owner, invoice.id, key);
    await ownerNowRemoved(s);
    const removed = await undo(s, s.owner, invoice.id, key);

    await refused(asTech, 403, "permission_denied");
    await refused(removed, 404, "not_found");
  });

  it("Given an owner of business A, when they undo a paid mark of business B's invoice, then they get 404 and it stays paid", async () => {
    const a = await shop();
    const b = await shop();
    const { invoice } = await sent(b);
    const paid = await answer(await pay(b, b.owner, invoice.id));

    const response = await undo(a, a.owner, invoice.id);

    await refused(response, 404, "not_found");
    expect(await answer(await read(b, b.owner, invoice.id))).toEqual(paid);
    // B's own owner can, so the 404 is about the business and not a missing route.
    expect((await answer(await undo(b, b.owner, invoice.id))).status).toBe("sent");
  });
});

describe("invoices: erase", () => {
  it("Given a customer is erased, when their jobs' invoices are read, then billTo, sentTo and note are null, the line text is erased, and number, amounts and dates stay, for drafts and sent copies", async () => {
    const s = await shop();
    const made = [await draft(s, { note: "For Carla" }), await sent(s, { note: "For Carla" })];
    for (const { jobId } of made) {
      await endJob(s, jobId, "canceled");
      await eraseCustomer(s, jobId);
    }

    for (const { jobId, invoice } of made) {
      const byId = await answer(await read(s, s.owner, invoice.id));
      const byJob = await answer(await readForJob(s, s.owner, jobId));

      expect(byId).toEqual({
        ...invoice,
        billTo: null,
        sentTo: null,
        note: null,
        lines: invoice.lines.map((line) => ({ ...line, text: "erased" })),
        updatedAt: expect.any(String),
      });
      expect(byJob).toEqual(byId);
    }
  });
});

describe("invoices: write after an erase", () => {
  it("Given a done job whose customer is erased, when its invoice is created, edited, sent or revised, then it answers 404 not_found and saves nothing; marking a sent one paid still works", async () => {
    const s = await shop();
    const bare = await newJob(s);
    await approvedEstimate(s, bare);
    const drafted = await draft(s);
    const mailed = await sent(s);
    for (const jobId of [bare, drafted.jobId, mailed.jobId]) {
      await endJob(s, jobId, "done");
      await eraseCustomer(s, jobId);
    }
    const personal = { note: "For Carla", lines: [{ text: "Carla", quantity: 1, unitCents: 1 }] };
    const before = await answer(await read(s, s.owner, drafted.invoice.id));

    const answers = [
      await create(s, s.owner, bare),
      await create(s, s.owner, bare, personal),
      await edit(s, s.owner, drafted.invoice.id, personal),
      await send(s, s.owner, drafted.invoice.id),
      await revise(s, s.owner, mailed.invoice.id),
    ];
    const paid = await answer(await pay(s, s.owner, mailed.invoice.id));

    for (const response of answers) await refused(response, 404, "not_found");
    expect(await countFor(s)).toBe(2);
    expect(await answer(await read(s, s.owner, drafted.invoice.id))).toEqual(before);
    expect(paid).toMatchObject({ status: "paid", billTo: null, note: null });
  });
});

describe("invoices: the same Idempotency-Key again", () => {
  it("Given a create, revise or pay, when it is sent again with the same Idempotency-Key, then it answers the same invoice and saves nothing new", async () => {
    const s = await shop();
    const jobId = await newJob(s);
    const [createKey, reviseKey, payKey] = [randomUUID(), randomUUID(), randomUUID()];

    const made = await answer(
      await create(s, s.owner, jobId, { lines: exampleLines }, createKey),
      201,
    );
    const madeAgain = await answer(
      await create(s, s.owner, jobId, { lines: exampleLines }, createKey),
      201,
    );
    await answer(await send(s, s.owner, made.id));
    const next = await answer(await revise(s, s.owner, made.id, reviseKey), 201);
    const nextAgain = await answer(await revise(s, s.owner, made.id, reviseKey), 201);
    const paid = await answer(await pay(s, s.owner, made.id, "check", payKey));
    const paidAgain = await answer(await pay(s, s.owner, made.id, "check", payKey));

    expect(madeAgain).toEqual(made);
    expect(nextAgain).toEqual(next);
    expect(paidAgain).toEqual(paid);
    expect(await countFor(s)).toBe(2);
  });

  it("Given an Idempotency-Key used for one request, when it comes with another body, then it answers 409 idempotency_key_reused", async () => {
    const s = await shop();
    const jobId = await newJob(s);
    const key = randomUUID();
    const made = await answer(await create(s, s.owner, jobId, { note: "One" }, key), 201);

    const response = await create(s, s.owner, jobId, { note: "Two" }, key);

    await refused(response, 409, "idempotency_key_reused");
    expect(await answer(await read(s, s.owner, made.id))).toEqual(made);
  });

  it("Given a tech's create, send, revise and pay, when they come again with the same key after the close, then billTo and note are null; when the job is another tech's, then 404", async () => {
    const s = await shop();
    const jobId = await newJob(s);
    await assign(s, jobId);
    const keys = [randomUUID(), randomUUID(), randomUUID(), randomUUID()] as const;
    const body = { lines: exampleLines, note: "Gate code 1234" };
    const made = await answer(await create(s, s.ann, jobId, body, keys[0]), 201);
    const all = async () => [
      await create(s, s.ann, jobId, body, keys[0]),
      await send(s, s.ann, made.id, {}, keys[1]),
      await revise(s, s.ann, made.id, keys[2]),
      await pay(s, s.ann, made.id, "cash", keys[3]),
    ];
    for (const response of await all()) {
      expect((await answer(response, response.status)).note).toBe("Gate code 1234");
    }

    await endJob(s, jobId, "done");
    const late = await all();
    await db.admin.begin(async (tx) => {
      await tx`set local session_replication_role = replica`;
      await tx`update jobs.jobs set tech_id = ${s.owner.userId} where id = ${jobId}`;
    });
    const moved = await all();

    expect(late.map((response) => response.status)).toEqual([201, 200, 201, 200]);
    for (const response of late) {
      expect(await answer(response, response.status)).toMatchObject({ billTo: null, note: null });
    }
    for (const response of moved) await refused(response, 404, "not_found");
  });
});

/** All seven invoice routes, on one job and one of its invoices. */
const everyRoute = async (s: Shop, who: Person, jobId: string, invoiceId: string) => [
  await create(s, who, jobId),
  await readForJob(s, who, jobId),
  await read(s, who, invoiceId),
  await edit(s, who, invoiceId, { note: "x" }),
  await send(s, who, invoiceId),
  await revise(s, who, invoiceId),
  await pay(s, who, invoiceId),
];

describe("invoices: permissions", () => {
  it("Given a tech assigned to the job, when they create, read, edit, send, revise and pay its invoice, then it works and sentTo is null", async () => {
    const s = await shop();
    const jobId = await newJob(s);
    await assign(s, jobId);

    const made = await answer(await create(s, s.ann, jobId, { lines: exampleLines }), 201);
    const edited = await answer(await edit(s, s.ann, made.id, { note: "Tomorrow" }));
    const mailed = await answer(await send(s, s.ann, made.id));
    const byId = await answer(await read(s, s.ann, made.id));
    const byJob = await answer(await readForJob(s, s.ann, jobId));
    const next = await answer(await revise(s, s.ann, made.id), 201);
    const paid = await answer(await pay(s, s.ann, made.id));

    expect(edited.note).toBe("Tomorrow");
    expect(next.version).toBe(2);
    expect([mailed, byId, byJob, paid].map((one) => one.status)).toEqual([
      "sent",
      "sent",
      "sent",
      "paid",
    ]);
    for (const one of [made, edited, mailed, byId, byJob, next, paid]) {
      expect(one.sentTo).toBeNull();
      expect(one.billTo?.name).toBe("Carla Customer");
    }
    expect((await answer(await read(s, s.owner, made.id))).sentTo).toBe("carla@example.com");
  });

  it("Given a tech's job just closed, when the tech reads its invoice, then `billTo` and `note` are null; for the owner they are there", async () => {
    const s = await shop();
    const { jobId, invoice } = await sent(s, { note: "Gate code 1234" });
    await endJob(s, jobId, "done");

    const byId = await answer(await read(s, s.ann, invoice.id));
    const byJob = await answer(await readForJob(s, s.ann, jobId));
    const owner = await answer(await read(s, s.owner, invoice.id));

    for (const one of [byId, byJob]) expect(one).toMatchObject({ billTo: null, note: null });
    expect(owner).toMatchObject({
      billTo: { name: "Carla Customer", address: "1 Main St, Austin" },
      note: "Gate code 1234",
    });
    expect(byId.lines).toEqual(owner.lines);
  });

  it("Given a tech's job just closed, when the tech creates, edits, sends, revises, resends and marks paid its invoice, then each works and each answer has `billTo`, `note` and `sentTo` null", async () => {
    const s = await shop();
    const jobId = await newJob(s);
    await endJob(s, jobId, "done");

    const made = await answer(await create(s, s.ann, jobId, { lines: exampleLines }), 201);
    const edited = await answer(await edit(s, s.ann, made.id, { note: "Gate code 5678" }));
    const mailed = await answer(await send(s, s.ann, made.id));
    const resent = await answer(
      await call(
        s.ann,
        "POST",
        `/v1/invoices/${made.id}/resend`,
        { businessId: s.businessId },
        randomUUID(),
      ),
    );
    const next = await answer(await revise(s, s.ann, made.id), 201);
    const paid = await answer(await pay(s, s.ann, made.id));

    for (const one of [made, edited, mailed, resent, next, paid]) {
      expect(one).toMatchObject({ billTo: null, note: null, sentTo: null });
    }
    expect(paid.status).toBe("paid");
  });

  it("Given that sent invoice, when the owner reads it, then it has the customer's name and address and the note the tech wrote, and the email is queued to the customer", async () => {
    const s = await shop();
    const jobId = await newJob(s);
    await endJob(s, jobId, "done");
    const made = await answer(await create(s, s.ann, jobId, { lines: exampleLines }), 201);
    await answer(await edit(s, s.ann, made.id, { note: "Gate code 5678" }));
    await answer(await send(s, s.ann, made.id));

    const owner = await answer(await read(s, s.owner, made.id));
    const [queued] = await db.admin<{ n: number }[]>`
      select count(*)::int as n from platform.queue
       where business_id = ${s.businessId} and kind = 'documents.email_invoice'
         and payload ->> 'invoiceId' = ${made.id}`;

    expect(owner).toMatchObject({
      billTo: { name: "Carla Customer", address: "1 Main St, Austin" },
      note: "Gate code 5678",
      sentTo: "carla@example.com",
    });
    expect(queued?.n).toBe(1);
  });

  it("Given an invoice sent before the close, when the same send is repeated with its key after the close, then `billTo` and `note` are null", async () => {
    const s = await shop();
    const jobId = await newJob(s);
    await assign(s, jobId);
    const made = await answer(
      await create(s, s.ann, jobId, { lines: exampleLines, note: "Gate code 1234" }),
      201,
    );
    const key = randomUUID();
    const before = await answer(await send(s, s.ann, made.id, {}, key));
    await endJob(s, jobId, "done");

    const again = await answer(await send(s, s.ann, made.id, {}, key));

    expect(before.note).toBe("Gate code 1234");
    expect(again).toMatchObject({ billTo: null, note: null });
  });

  it("Given a tech not assigned to the job, when they call any invoice route for it, then they get 404", async () => {
    const s = await shop();
    const { jobId, invoice } = await draft(s);
    const bare = await newJob(s);

    const answers = [
      await create(s, s.ann, bare),
      ...(await everyRoute(s, s.ann, jobId, invoice.id)),
    ];

    for (const response of answers) await refused(response, 404, "not_found");
    expect(await answer(await read(s, s.owner, invoice.id))).toEqual(invoice);
  });

  it("Given a person whose role lacks job.close, when they call any invoice route, then they get 403 permission_denied", async () => {
    const s = await shop();
    const { jobId, invoice } = await draft(s);
    await assign(s, jobId);
    await db.admin`
      delete from identity.role_permissions p using identity.memberships m
       where m.user_id = ${s.ann.userId} and m.business_id = ${s.businessId}
         and p.role_id = m.role_id and p.permission_key = 'job.close'`;
    const ann = { ...s.ann, bearer: (await db.tokenFor(s.ann.userId)).bearer };

    const answers = await everyRoute(s, ann, jobId, invoice.id);

    for (const response of answers) await refused(response, 403, "permission_denied");
  });

  it("Given an owner of business A, when they call an invoice route with business B's invoice or job, then they get 404", async () => {
    const a = await shop();
    const b = await shop();
    const { jobId, invoice } = await draft(b);

    const answers = await everyRoute(a, a.owner, jobId, invoice.id);

    for (const response of answers) await refused(response, 404, "not_found");
    expect(await answer(await read(b, b.owner, invoice.id))).toEqual(invoice);
  });

  it("Given a tech removed from the business after their token was issued, when they call an invoice route, then they get 404", async () => {
    const s = await shop();
    const { jobId, invoice } = await draft(s);
    await assign(s, jobId);
    await answer(await read(s, s.ann, invoice.id));
    await db.admin`
      update identity.memberships set active = false
       where user_id = ${s.ann.userId} and business_id = ${s.businessId}`;

    const answers = await everyRoute(s, s.ann, jobId, invoice.id);

    for (const response of answers) await refused(response, 404, "not_found");
  });
});

// Spec: agent-os/specs/2026-12-24-0600-invoice-seen-version (B570)
const theirChanges = {
  note: "Ann's note",
  lines: [{ text: "Deadbolt", quantity: 1, unitCents: 1100 }],
};
const myChanges = {
  note: "Mine",
  lines: [{ text: "Safe opening", quantity: 1, unitCents: 7000 }],
};

/** What no answer ever holds as an `updatedAt`. */
const badTimes = [
  "2026-12-22T10:00:00Z",
  "2026-12-22T10:00:00.123456Z",
  "2026-12-22T10:00:00.123+02:00",
  "yesterday",
  null,
  "0000-01-01T00:00:00.000Z",
];

/** A draft the owner opened (`seen`), then the job's tech saved (`now`). */
async function savedByTech(s: Shop, changes: object = theirChanges) {
  const made = await draft(s);
  await assign(s, made.jobId);
  const seen = made.invoice;
  const now = await answer(await edit(s, s.ann, seen.id, changes));
  return { jobId: made.jobId, seen, now };
}

describe("invoices: edit and send what the person saw", () => {
  it("Given a draft another person saved after the owner opened it, when the owner edits it with the old updatedAt, then it answers 409 invoice_changed and the other person's lines, note and totals stay", async () => {
    const s = await shop();
    const { seen, now } = await savedByTech(s);

    const response = await edit(s, s.owner, seen.id, { ...myChanges, updatedAt: seen.updatedAt });

    await refused(response, 409, "invoice_changed");
    expect(now).toMatchObject({ note: "Ann's note", subtotalCents: 1100 });
    expect(await answer(await read(s, s.owner, seen.id))).toEqual(now);
  });

  it("Given a draft another person saved after the owner opened it, when the owner sends it with the old updatedAt, then it answers 409 invoice_changed, it stays a draft, and no InvoiceSent and no email are written", async () => {
    const s = await shop();
    const { seen, now } = await savedByTech(s);

    const response = await send(s, s.owner, seen.id, { updatedAt: seen.updatedAt });

    await refused(response, 409, "invoice_changed");
    expect(now.status).toBe("draft");
    expect(await answer(await read(s, s.owner, seen.id))).toEqual(now);
    expect(await sentEvents(s)).toEqual([]);
    expect(await queuedEmails(s)).toBe(0);
  });

  it("Given a draft nobody else changed, when it is edited, edited again and sent, each with the updatedAt of the answer before, then each answers 200", async () => {
    const s = await shop();
    const { invoice } = await draft(s);
    const { updatedAt } = invoice;

    const first = await answer(await edit(s, s.owner, invoice.id, { note: "One", updatedAt }));
    const second = await answer(
      await edit(s, s.owner, invoice.id, { lines: myChanges.lines, updatedAt: first.updatedAt }),
    );
    const last = await answer(await send(s, s.owner, invoice.id, { updatedAt: second.updatedAt }));

    expect(last).toMatchObject({ status: "sent", note: "One", subtotalCents: 7000 });
  });

  it("Given a draft another person saved, when the owner edits or sends it with no updatedAt, then it answers 200 as before", async () => {
    const s = await shop();
    const { seen } = await savedByTech(s);

    const edited = await answer(await edit(s, s.owner, seen.id, { note: "Mine" }));
    const mailed = await answer(await send(s, s.owner, seen.id));

    expect(edited).toMatchObject({ note: "Mine", subtotalCents: 1100 });
    expect(mailed.status).toBe("sent");
  });

  it("Given an old updatedAt, when a canceled job's draft, a sent invoice, or a draft whose earlier version is paid is edited or sent, then it answers job_canceled, invoice_frozen or invoice_paid as before; a send of a draft with no lines answers no_lines", async () => {
    const s = await shop();
    const canceled = await savedByTech(s);
    await endJob(s, canceled.jobId, "canceled");
    const mailed = await savedByTech(s);
    await answer(await send(s, s.owner, mailed.seen.id));
    const { first, second } = await revised(s);
    await answer(await edit(s, s.owner, second.id, theirChanges));
    await answer(await pay(s, s.owner, first.id));
    const empty = await savedByTech(s, { lines: [] });
    const cases = [
      { seen: canceled.seen, code: "job_canceled" },
      { seen: mailed.seen, code: "invoice_frozen" },
      { seen: second, code: "invoice_paid" },
    ];

    for (const { seen, code } of cases) {
      const { updatedAt } = seen;
      await refused(await edit(s, s.owner, seen.id, { note: "Mine", updatedAt }), 409, code);
      await refused(await send(s, s.owner, seen.id, { updatedAt }), 409, code);
    }
    const { updatedAt } = empty.seen;
    await refused(await send(s, s.owner, empty.seen.id, { updatedAt }), 422, "no_lines");
  });

  it("Given an old updatedAt, when an edit is also over the highest total, or a send has no customer email or no business address, then it answers 409 invoice_changed", async () => {
    const s = await shop();
    const bare = await shop();
    const over = await savedByTech(s);
    const noEmail = await savedByTech(s);
    await db.admin`
      update customers.customers set email = null
       where id = (select customer_id from jobs.jobs where id = ${noEmail.jobId})`;
    const noAddress = await savedByTech(bare);
    await db.admin`
      update identity.businesses
         set address_street = null, address_unit = null, address_city = null,
             address_region = null, address_postal_code = null, address_country = null
       where id = ${bare.businessId}`;
    const lines = [{ text: "Safe", quantity: 1, unitCents: MAX_QUOTED_PRICE_CENTS }];
    const editAt = (updatedAt: string) => edit(s, s.owner, over.seen.id, { lines, updatedAt });
    const sendAt = (at: Shop, id: string, updatedAt: string) =>
      send(at, at.owner, id, { updatedAt });

    const tooLarge = await editAt(over.seen.updatedAt);
    const unmailed = await sendAt(s, noEmail.seen.id, noEmail.seen.updatedAt);
    const unaddressed = await sendAt(bare, noAddress.seen.id, noAddress.seen.updatedAt);

    for (const response of [tooLarge, unmailed, unaddressed]) {
      await refused(response, 409, "invoice_changed");
    }
    // With the right time each gives its own refusal, so each had the second problem too.
    await refused(await editAt(over.now.updatedAt), 422, "total_too_large");
    await refused(
      await sendAt(s, noEmail.seen.id, noEmail.now.updatedAt),
      422,
      "no_customer_email",
    );
    await refused(
      await sendAt(bare, noAddress.seen.id, noAddress.now.updatedAt),
      422,
      "no_business_address",
    );
  });

  it("Given an updatedAt that is not a UTC time with 3 decimals, when an edit or a send holds it, then it answers 400 validation_failed and nothing changes", async () => {
    const s = await shop();
    const { invoice } = await draft(s);

    for (const updatedAt of badTimes) {
      const edited = await edit(s, s.owner, invoice.id, { note: "Mine", updatedAt });
      const mailed = await send(s, s.owner, invoice.id, { updatedAt });

      await refused(edited, 400, "validation_failed");
      await refused(mailed, 400, "validation_failed");
    }
    expect(await answer(await read(s, s.owner, invoice.id))).toEqual(invoice);
  });
});

describe("invoices: an edit and another write at the same moment", () => {
  it("Given two edits with the same updatedAt, when both wait on the job's lock, then the first is saved and the second answers 409 invoice_changed", async () => {
    const s = await shop();
    const { jobId, invoice } = await draft(s);
    const { updatedAt } = invoice;

    const [first, second] = await inOrderAtJobRow(db.admin, jobId, [
      () => edit(s, s.owner, invoice.id, { ...myChanges, updatedAt }),
      () => edit(s, s.owner, invoice.id, { ...theirChanges, updatedAt }),
    ]);

    const saved = await answer(first as Response);
    expect(saved.note).toBe("Mine");
    await refused(second as Response, 409, "invoice_changed");
    expect(await answer(await read(s, s.owner, invoice.id))).toEqual(saved);
  });

  it("Given an edit and a send with the same updatedAt, when both wait on the job's lock and the edit is first, then the send answers 409 invoice_changed; when the send is first, the edit answers 409 invoice_frozen", async () => {
    const s = await shop();
    const one = await draft(s);
    const other = await draft(s);
    const editOf = ({ id, updatedAt }: Invoice) =>
      edit(s, s.owner, id, { ...myChanges, updatedAt });
    const sendOf = ({ id, updatedAt }: Invoice) => send(s, s.owner, id, { updatedAt });

    const [edited, sendAfter] = await inOrderAtJobRow(db.admin, one.jobId, [
      () => editOf(one.invoice),
      () => sendOf(one.invoice),
    ]);
    const [mailed, editAfter] = await inOrderAtJobRow(db.admin, other.jobId, [
      () => sendOf(other.invoice),
      () => editOf(other.invoice),
    ]);

    const saved = await answer(edited as Response);
    await refused(sendAfter as Response, 409, "invoice_changed");
    expect(await answer(await read(s, s.owner, one.invoice.id))).toEqual(saved);
    const frozen = await answer(mailed as Response);
    expect(frozen).toMatchObject({ status: "sent", lines: other.invoice.lines });
    await refused(editAfter as Response, 409, "invoice_frozen");
    expect(await answer(await read(s, s.owner, other.invoice.id))).toEqual(frozen);
  });
});

describe("invoices: edit and send repeats with updatedAt", () => {
  it("Given a send with updatedAt, when it comes again with the same Idempotency-Key and body, then it answers 200 with the sent invoice, and one InvoiceSent and one email are written", async () => {
    const s = await shop();
    const { invoice } = await draft(s);
    const body = { updatedAt: invoice.updatedAt };
    const key = randomUUID();
    const first = await answer(await send(s, s.owner, invoice.id, body, key));

    const again = await send(s, s.owner, invoice.id, body, key);

    expect(first.status).toBe("sent");
    expect(await answer(again)).toEqual(first);
    expect(await sentEvents(s)).toHaveLength(1);
    expect(await queuedEmails(s)).toBe(1);
  });

  it("Given a send with updatedAt that landed, when the same Idempotency-Key comes with another updatedAt, then it answers 409 idempotency_key_reused", async () => {
    const s = await shop();
    const { invoice } = await draft(s);
    const key = randomUUID();
    const { updatedAt } = invoice;
    const first = await answer(await send(s, s.owner, invoice.id, { updatedAt }, key));

    const response = await send(s, s.owner, invoice.id, { updatedAt: first.updatedAt }, key);

    expect(first.updatedAt).not.toBe(updatedAt);
    await refused(response, 409, "idempotency_key_reused");
  });

  it("Given an edit that landed, when the same edit comes again with the updatedAt from before it, then it answers 409 invoice_changed and the saved invoice stays as it was", async () => {
    const s = await shop();
    const { invoice } = await draft(s);
    const body = { ...myChanges, updatedAt: invoice.updatedAt };
    const saved = await answer(await edit(s, s.owner, invoice.id, body));

    const again = await edit(s, s.owner, invoice.id, body);

    await refused(again, 409, "invoice_changed");
    expect(await answer(await read(s, s.owner, invoice.id))).toEqual(saved);
  });
});

describe("invoices: edit and send permissions with updatedAt", () => {
  it("Given a tech assigned to the job, when they edit or send its invoice with the right updatedAt, then it works; with an old one they get 409 invoice_changed", async () => {
    const s = await shop();
    const made = await draft(s);
    await assign(s, made.jobId);
    const seen = made.invoice;
    const now = await answer(await edit(s, s.owner, seen.id, { note: "The owner's note" }));
    const old = { note: "Ann's note", updatedAt: seen.updatedAt };

    const oldEdit = await edit(s, s.ann, seen.id, old);
    const oldSend = await send(s, s.ann, seen.id, { updatedAt: seen.updatedAt });
    const edited = await edit(s, s.ann, seen.id, { ...old, updatedAt: now.updatedAt });

    await refused(oldEdit, 409, "invoice_changed");
    await refused(oldSend, 409, "invoice_changed");
    const saved = await answer(edited);
    expect(saved.note).toBe("Ann's note");
    const mailed = await send(s, s.ann, seen.id, { updatedAt: saved.updatedAt });
    expect((await answer(mailed)).status).toBe("sent");
  });

  it("Given a tech not assigned to the job, or an owner of another business, when they edit or send the invoice with a right or an old updatedAt, then they get 404 both times", async () => {
    const s = await shop();
    const other = await shop();
    const seen = (await draft(s)).invoice;
    const now = await answer(await edit(s, s.owner, seen.id, { note: "The owner's note" }));
    // The other owner names either business.
    const callers = [
      { names: s, who: s.ann },
      { names: s, who: other.owner },
      { names: other, who: other.owner },
    ];

    for (const { names, who } of callers) {
      for (const { updatedAt } of [now, seen]) {
        const edited = await edit(names, who, seen.id, { note: "Mine", updatedAt });
        const mailed = await send(names, who, seen.id, { updatedAt });

        await refused(edited, 404, "not_found");
        await refused(mailed, 404, "not_found");
      }
    }
    expect(await answer(await read(s, s.owner, seen.id))).toEqual(now);
  });
});

// B591. Spec: agent-os/specs/2026-12-26-1400-cancel-invoice
type SeenByOwner = Pick<Invoice, "id" | "updatedAt">;
/** Cancels a sent invoice or deletes a draft, as the person saw it. */
const cancel = (s: Shop, who: Person, { id, updatedAt }: SeenByOwner, key: string = randomUUID()) =>
  call(who, "POST", `/v1/invoices/${id}/cancel`, { businessId: s.businessId, updatedAt }, key);

/** A sent invoice the owner canceled: `before` it was sent. */
async function canceled(s: Shop, body: object = {}) {
  const { jobId, invoice: before } = await sent(s, body);
  return { jobId, before, invoice: await answer(await cancel(s, s.owner, before)) };
}

/** Deletes a draft as it is now: the answer holds no invoice. */
async function deleteDraft(s: Shop, seen: SeenByOwner) {
  const response = await cancel(s, s.owner, seen);
  await expectStatus(response, 200);
  expect(await response.json()).toEqual({ invoice: null });
}

/** Every invoice and line of the business, and what waits to be sent: what a refusal must not touch. */
async function savedIn(s: Shop) {
  const invoices = await db.admin`
    select to_jsonb(i) as row from documents.invoices i
     where business_id = ${s.businessId} order by number, version, id`;
  const lines = await db.admin`
    select to_jsonb(l) as row from documents.invoice_lines l
     where business_id = ${s.businessId} order by invoice_id, position`;
  return { invoices: [...invoices], lines: [...lines], ...(await writtenOut(s)) };
}

/** How many emails, notices and events the business has. */
async function writtenOut(s: Shop) {
  const [row] = await db.admin`
    select (select count(*)::int from platform.queue where business_id = ${s.businessId}) as queued,
           (select count(*)::int from platform.outbox where business_id = ${s.businessId}) as events,
           (select count(*)::int from messaging.notifications
             where business_id = ${s.businessId}) as notices`;
  return { ...row };
}

/** What a canceled invoice keeps of the sent one. */
const asCanceled = (before: Invoice) => ({
  ...before,
  status: "replaced",
  canceledAt: expect.any(String),
  canceledInvoices: [],
  updatedAt: expect.any(String),
});

describe("invoices: cancel a sent one", () => {
  it("Given a sent invoice, when the owner cancels it, then it answers 200 with `canceledAt` now and status replaced, and its number, version, lines, totals, billTo, sentTo, note and sentAt do not change", async () => {
    const s = await shop();
    const { invoice } = await sent(s, { note: "Side door" });

    const response = await cancel(s, s.owner, invoice);

    const after = await answer(response);
    expect(after).toEqual(asCanceled(invoice));
    expectNow(after.canceledAt ?? null);
    expect(invoice).toMatchObject({ status: "sent", canceledAt: null, canceledInvoices: [] });
    expect(after).toMatchObject({ note: "Side door", sentTo: "carla@example.com" });
  });

  it("Given a canceled invoice, when `getInvoice` or `getJobInvoice` reads it, then both answer it with the same `canceledAt`", async () => {
    const s = await shop();
    const { jobId, invoice } = await canceled(s);

    const byId = await answer(await read(s, s.owner, invoice.id));
    const byJob = await answer(await readForJob(s, s.owner, jobId));

    expect(invoice.canceledAt).toEqual(expect.any(String));
    expect(byId).toEqual(invoice);
    expect(byJob).toEqual(invoice);
  });

  it("Given a done job whose customer paid at the close, when its unpaid invoice is canceled, then no ledger row is added and the job's amount, tax, payment method, shares and the tech's balance stay the same", async () => {
    const s = await shop();
    const jobId = await newJob(s);
    await endJob(s, jobId, "done", 20_000, { taxBasisPoints: 825 });
    const made = await answer(await create(s, s.owner, jobId, { lines: exampleLines }), 201);
    const unpaid = await answer(await send(s, s.owner, made.id));
    const before = await moneyOf(s, jobId);

    const response = await cancel(s, s.owner, unpaid);

    expect((await answer(response)).canceledAt).toEqual(expect.any(String));
    expect(before.entries).not.toHaveLength(0);
    expect(before.job).toMatchObject({ payment_method: "cash", tax_basis_points: 825 });
    expect(await moneyOf(s, jobId)).toEqual(before);
  });

  it("Given a canceled job with a sent invoice, or a sent invoice whose customer was erased, when it is canceled, then it works", async () => {
    const s = await shop();
    const ofCanceledJob = await sent(s);
    await endJob(s, ofCanceledJob.jobId, "canceled");
    const ofErased = await sent(s, { note: "For Carla" });
    await endJob(s, ofErased.jobId, "canceled");
    await eraseCustomer(s, ofErased.jobId);
    const erased = await answer(await read(s, s.owner, ofErased.invoice.id));

    const first = await answer(await cancel(s, s.owner, ofCanceledJob.invoice));
    const second = await answer(await cancel(s, s.owner, erased));

    expect(first).toEqual(asCanceled(ofCanceledJob.invoice));
    expect(second).toEqual(asCanceled(erased));
    expect(second).toMatchObject({ billTo: null, sentTo: null, note: null });
  });

  it("Given a sent invoice whose paid mark was undone, when it is canceled, then it works and `wentOutPaid` is false", async () => {
    const s = await shop();
    const { invoice: made } = await draft(s);
    await answer(await send(s, s.owner, made.id, { paymentMethod: "cash" }));
    const undone = await answer(await undo(s, s.owner, made.id));

    const response = await cancel(s, s.owner, undone);

    expect(undone).toMatchObject({ status: "sent", wentOutPaid: true });
    expect(await answer(response)).toEqual({ ...asCanceled(undone), wentOutPaid: false });
  });

  it("Given a paid invoice, when it is canceled, then it answers 409 invoice_paid and stays paid; after Undo paid it can be canceled", async () => {
    const s = await shop();
    const { invoice } = await sent(s);
    const paid = await answer(await pay(s, s.owner, invoice.id));

    const response = await cancel(s, s.owner, paid);

    await refused(response, 409, "invoice_paid");
    expect(await answer(await read(s, s.owner, invoice.id))).toEqual(paid);
    const undone = await answer(await undo(s, s.owner, invoice.id));
    const after = await answer(await cancel(s, s.owner, undone));
    expect(after.canceledAt).toEqual(expect.any(String));
  });

  it("Given a replaced version, when it is canceled, then it answers 409 invoice_replaced", async () => {
    const s = await shop();
    const { first, second } = await revised(s);
    await answer(await send(s, s.owner, second.id));
    const replaced = await answer(await read(s, s.owner, first.id));
    const before = await savedIn(s);

    const response = await cancel(s, s.owner, replaced);

    expect(replaced).toMatchObject({ status: "replaced", canceledAt: null });
    await refused(response, 409, "invoice_replaced");
    expect(await savedIn(s)).toEqual(before);
  });

  it("Given a sent version with a newer draft, when the sent one is canceled, then it answers 409 not_newest and both stay; once the draft is deleted it can be canceled", async () => {
    const s = await shop();
    const { first, second } = await revised(s);
    const before = await savedIn(s);

    const response = await cancel(s, s.owner, first);

    await refused(response, 409, "not_newest");
    expect(await savedIn(s)).toEqual(before);
    await deleteDraft(s, second);
    expect(await answer(await cancel(s, s.owner, first))).toEqual(asCanceled(first));
  });

  it("Given a canceled invoice, when it is paid, resent, revised or canceled, then each answers 409 invoice_canceled; edited or sent, 409 invoice_frozen; undone, 409 invoice_not_paid", async () => {
    const s = await shop();
    const { invoice } = await canceled(s);
    const { id } = invoice;
    const before = await savedIn(s);
    const resend = call(
      s.owner,
      "POST",
      `/v1/invoices/${id}/resend`,
      { businessId: s.businessId },
      randomUUID(),
    );

    await refused(await pay(s, s.owner, id), 409, "invoice_canceled");
    await refused(await resend, 409, "invoice_canceled");
    await refused(await revise(s, s.owner, id), 409, "invoice_canceled");
    await refused(await cancel(s, s.owner, invoice), 409, "invoice_canceled");
    await refused(await edit(s, s.owner, id, { note: "x" }), 409, "invoice_frozen");
    await refused(await send(s, s.owner, id), 409, "invoice_frozen");
    await refused(await undo(s, s.owner, id), 409, "invoice_not_paid");
    expect(await savedIn(s)).toEqual(before);
  });
});

describe("invoices: delete a draft", () => {
  it("Given a job with only a draft, when the owner deletes it, then it answers 200 with invoice null, and `getInvoice` and `getJobInvoice` answer 404", async () => {
    const s = await shop();
    const { jobId, invoice } = await draft(s);

    const response = await cancel(s, s.owner, invoice);

    await expectStatus(response, 200);
    expect(await response.json()).toEqual({ invoice: null });
    await refused(await read(s, s.owner, invoice.id), 404, "not_found");
    await refused(await readForJob(s, s.owner, jobId), 404, "not_found");
  });

  it("Given a draft version 2 over a sent version 1, when the draft is deleted, then `getJobInvoice` answers version 1, still unpaid, and it can be paid, resent or canceled", async () => {
    const s = await shop();
    const next: ((id: string, seen: Invoice) => Promise<Response> | Response)[] = [
      (id) => pay(s, s.owner, id),
      (id) =>
        call(
          s.owner,
          "POST",
          `/v1/invoices/${id}/resend`,
          { businessId: s.businessId },
          randomUUID(),
        ),
      (_id, seen) => cancel(s, s.owner, seen),
    ];
    for (const act of next) {
      const { jobId, first, second } = await revised(s);

      await deleteDraft(s, second);

      const now = await answer(await readForJob(s, s.owner, jobId));
      expect(now).toEqual(first);
      expect(now.status).toBe("sent");
      await answer(await act(first.id, now));
    }
  });

  it("Given a deleted version 2, when version 1 is revised again, then the new draft is version 2 and it can be sent", async () => {
    const s = await shop();
    const { jobId, first, second } = await revised(s);
    await deleteDraft(s, second);

    const again = await answer(await revise(s, s.owner, first.id), 201);
    const mailed = await answer(await send(s, s.owner, again.id));

    expect(again).toMatchObject({
      number: first.number,
      version: 2,
      status: "draft",
      previousVersionId: first.id,
    });
    expect(again.id).not.toBe(second.id);
    expect(mailed.status).toBe("sent");
    expect((await answer(await readForJob(s, s.owner, jobId))).id).toBe(again.id);
    expect((await answer(await read(s, s.owner, first.id))).status).toBe("replaced");
  });

  it("Given a draft over a version that was marked paid meanwhile, when the draft is deleted, then it works and the paid one stays", async () => {
    const s = await shop();
    const { jobId, first, second } = await revised(s);
    const paid = await answer(await pay(s, s.owner, first.id));

    await deleteDraft(s, second);

    await refused(await read(s, s.owner, second.id), 404, "not_found");
    expect(paid.status).toBe("paid");
    expect(await answer(await readForJob(s, s.owner, jobId))).toEqual(paid);
  });

  it("Given a draft of a canceled job or of an erased customer, when it is deleted, then it works", async () => {
    const s = await shop();
    const ofCanceledJob = await draft(s);
    await endJob(s, ofCanceledJob.jobId, "canceled");
    const ofErased = await draft(s, { note: "For Carla" });
    await endJob(s, ofErased.jobId, "canceled");
    await eraseCustomer(s, ofErased.jobId);
    const erased = await answer(await read(s, s.owner, ofErased.invoice.id));

    await deleteDraft(s, ofCanceledJob.invoice);
    await deleteDraft(s, erased);

    for (const { invoice } of [ofCanceledJob, ofErased]) {
      await refused(await read(s, s.owner, invoice.id), 404, "not_found");
    }
  });

  it("Given a deleted draft, when its row is read in the database, then it has `deleted_at` and its lines, and an erase of its customer still clears its note and line text", async () => {
    const s = await shop();
    const { jobId, invoice } = await draft(s, { note: "For Carla" });
    const row = async () => {
      const [one] = await db.admin`
        select i.status, i.deleted_at is not null as deleted, i.note,
               (select array_agg(l.text order by l.position) from documents.invoice_lines l
                 where l.invoice_id = i.id) as lines
          from documents.invoices i where i.id = ${invoice.id}`;
      return { ...one };
    };

    await deleteDraft(s, invoice);

    expect(await row()).toEqual({
      status: "draft",
      deleted: true,
      note: "For Carla",
      lines: exampleLines.map((line) => line.text),
    });
    await endJob(s, jobId, "canceled");
    await eraseCustomer(s, jobId);
    expect(await row()).toEqual({
      status: "draft",
      deleted: true,
      note: null,
      lines: exampleLines.map(() => "erased"),
    });
  });
});

describe("invoices: a new one after a cancel", () => {
  it("Given a job whose invoice was canceled, when an invoice is created, then it answers 201 with the next number, version 1, status draft, and `canceledInvoices` holds the canceled one's id and number", async () => {
    const s = await shop();
    const { jobId, invoice: old } = await canceled(s);

    const response = await create(s, s.owner, jobId, { lines: exampleLines });

    expect(await answer(response, 201)).toMatchObject({
      number: old.number + 1,
      version: 1,
      previousVersionId: null,
      status: "draft",
      canceledAt: null,
      canceledInvoices: [{ id: old.id, number: old.number }],
    });
  });

  it("Given a canceled version 2 whose version 1 is replaced, when an invoice is created, sent and paid, then each works, and `getJobInvoice` answers the new one at each step", async () => {
    const s = await shop();
    const { jobId, second } = await revised(s);
    const old = await answer(await send(s, s.owner, second.id));
    await answer(await cancel(s, s.owner, old));
    const now = async () => answer(await readForJob(s, s.owner, jobId));

    const made = await answer(await create(s, s.owner, jobId, { lines: exampleLines }), 201);
    const afterCreate = await now();
    const mailed = await answer(await send(s, s.owner, made.id));
    const afterSend = await now();
    const paid = await answer(await pay(s, s.owner, made.id));
    const afterPay = await now();

    expect([made.status, mailed.status, paid.status]).toEqual(["draft", "sent", "paid"]);
    expect([afterCreate, afterSend, afterPay]).toEqual([made, mailed, paid]);
    expect(made.version).toBe(1);
    // Only the canceled version itself, not the one it had replaced.
    expect(paid.canceledInvoices).toEqual([{ id: old.id, number: old.number }]);
  });

  it("Given two canceled invoices and a live one, when the job's invoice is read, then `canceledInvoices` has both, highest number first; for a job with none it is empty", async () => {
    const s = await shop();
    const { jobId, invoice: one } = await canceled(s);
    const again = await answer(await create(s, s.owner, jobId, { lines: exampleLines }), 201);
    const two = await answer(
      await cancel(s, s.owner, await answer(await send(s, s.owner, again.id))),
    );
    const live = await answer(await create(s, s.owner, jobId, { lines: exampleLines }), 201);
    const plain = await draft(s);

    const read1 = await answer(await readForJob(s, s.owner, jobId));
    const read2 = await answer(await readForJob(s, s.owner, plain.jobId));

    expect(read1.id).toBe(live.id);
    expect(read1.canceledInvoices).toEqual([
      { id: two.id, number: two.number },
      { id: one.id, number: one.number },
    ]);
    expect(two.number).toBeGreaterThan(one.number);
    // A canceled one names the others, never itself.
    expect((await answer(await read(s, s.owner, two.id))).canceledInvoices).toEqual([
      { id: one.id, number: one.number },
    ]);
    expect(read2.canceledInvoices).toEqual([]);
  });

  it("Given a deleted draft with the highest number, when the next invoice is created, then it gets the number after it, never the same one", async () => {
    const s = await shop();
    const { jobId, invoice } = await draft(s);
    await deleteDraft(s, invoice);

    const sameJob = await answer(await create(s, s.owner, jobId, { lines: exampleLines }), 201);
    const otherJob = (await draft(s)).invoice;

    expect(sameJob).toMatchObject({ number: invoice.number + 1, version: 1 });
    expect(sameJob.canceledInvoices).toEqual([]);
    expect(otherJob.number).toBe(invoice.number + 2);
  });

  it("Given a job with a live invoice beside a canceled one, when an invoice is created, then it answers 409 invoice_exists", async () => {
    const s = await shop();
    const { jobId } = await canceled(s);
    const live = await answer(await create(s, s.owner, jobId, { lines: exampleLines }), 201);

    // As a draft, sent and paid.
    await refused(await create(s, s.owner, jobId), 409, "invoice_exists");
    await answer(await send(s, s.owner, live.id));
    await refused(await create(s, s.owner, jobId), 409, "invoice_exists");
    await answer(await pay(s, s.owner, live.id));
    await refused(await create(s, s.owner, jobId), 409, "invoice_exists");
    expect(await countFor(s)).toBe(2);
  });

  it("Given a canceled job whose invoice was canceled, when an invoice is created, then it answers 409 job_canceled", async () => {
    const s = await shop();
    const { jobId } = await canceled(s);
    await endJob(s, jobId, "canceled");

    const response = await create(s, s.owner, jobId, { lines: exampleLines });

    await refused(response, 409, "job_canceled");
    expect(await countFor(s)).toBe(1);
  });
});

describe("invoices: a canceled one in the lists and Insights", () => {
  const ask = async (s: Shop, method: string, path: string, body?: object) => {
    const response = await call(s.owner, method, path, body);
    await expectStatus(response, 200);
    // biome-ignore lint/suspicious/noExplicitAny: five answers of other modules, read by a few keys.
    return (await response.json()) as any;
  };
  /** The unpaid money as every list says it. */
  async function unpaidIn(s: Shop) {
    const q = `businessId=${s.businessId}`;
    const listed = await ask(s, "POST", "/v1/jobs-table/search", {
      businessId: s.businessId,
      withUnpaid: true,
      unpaid: true,
    });
    const board = await ask(s, "GET", `/v1/board?${q}`);
    const settle = await ask(s, "GET", `/v1/jobs-to-settle?${q}`);
    const insights = await ask(s, "GET", `/v1/insights/money-to-act-on?${q}`);
    return {
      jobs: listed.items.map((item: { id: string }) => item.id),
      listedCents: listed.totals.unpaidCents,
      today: board.unpaid,
      customersOweCents: settle.totals.customersOweCents,
      insightsCents: insights.unpaid.totalCents,
    };
  }
  /** A done job with an unpaid invoice of $469.81 sent 8 days ago. */
  async function oldUnpaid(s: Shop) {
    const jobId = await newJob(s);
    await endJob(s, jobId, "done");
    const made = await answer(
      await create(s, s.owner, jobId, { lines: exampleLines, taxBasisPoints: 825 }),
      201,
    );
    await answer(await send(s, s.owner, made.id));
    await db.admin.begin(async (tx) => {
      await tx`set local session_replication_role = replica`;
      await tx`
        update documents.invoices set sent_at = now() - interval '8 days' where id = ${made.id}`;
    });
    return { jobId, invoice: await answer(await read(s, s.owner, made.id)) };
  }

  it("Given an unpaid invoice sent 8 days ago on a done job, when it is canceled, then the job leaves Unpaid and its total, Today's unpaid count, Jobs to settle and Insights money to act on", async () => {
    const s = await shop();
    const { jobId, invoice } = await oldUnpaid(s);
    const before = await unpaidIn(s);

    await answer(await cancel(s, s.owner, invoice));

    expect(before).toEqual({
      jobs: [jobId],
      listedCents: 46_981,
      today: { invoices: 1, totalCents: 46_981 },
      customersOweCents: 46_981,
      insightsCents: 46_981,
    });
    expect(await unpaidIn(s)).toEqual({
      jobs: [],
      listedCents: 0,
      today: null,
      customersOweCents: 0,
      insightsCents: 0,
    });
  });

  it("Given a done job with an invoice, when the invoice is canceled, then the month's revenue, the owner insights and the returning customers stay the same", async () => {
    const s = await shop();
    const { invoice } = await oldUnpaid(s);
    const q = `businessId=${s.businessId}`;
    const numbers = async () => ({
      month: await ask(s, "GET", `/v1/insights/month?${q}`),
      owner: await ask(s, "GET", `/v1/insights/owner?${q}`),
      returning: await ask(s, "GET", `/v1/insights/returning-customers?${q}`),
    });
    const before = await numbers();

    await answer(await cancel(s, s.owner, invoice));

    // The job's $200.00 is in them.
    expect(JSON.stringify(before.month)).toContain("20000");
    expect(JSON.stringify(before.owner)).toContain("20000");
    expect(await numbers()).toEqual(before);
  });
});

describe("invoices: cancel and what goes out", () => {
  it("Given a cancel or a delete, when it is saved, then no email, notice or outbox event is written", async () => {
    const s = await shop();
    const { invoice: unpaid } = await sent(s);
    const { invoice: unsent } = await draft(s);
    const before = await writtenOut(s);

    await answer(await cancel(s, s.owner, unpaid));
    await deleteDraft(s, unsent);

    expect(before).toMatchObject({ queued: expect.any(Number), events: expect.any(Number) });
    expect(await writtenOut(s)).toEqual(before);
  });
});

describe("invoices: cancel, two people at once", () => {
  it("Given a draft another person edited, when it is deleted with the old updatedAt, then it answers 409 invoice_changed and the draft stays", async () => {
    const s = await shop();
    const { seen, now } = await savedByTech(s);

    const response = await cancel(s, s.owner, seen);

    await refused(response, 409, "invoice_changed");
    expect(await answer(await read(s, s.owner, seen.id))).toEqual(now);
  });

  it("Given a draft another person sent, when it is deleted with the draft's updatedAt, then it answers 409 invoice_changed and it stays unpaid, not canceled", async () => {
    const s = await shop();
    const { invoice: seen } = await draft(s);
    const mailed = await answer(await send(s, s.owner, seen.id));

    const response = await cancel(s, s.owner, seen);

    await refused(response, 409, "invoice_changed");
    expect(await answer(await read(s, s.owner, seen.id))).toEqual(mailed);
    expect(mailed).toMatchObject({ status: "sent", canceledAt: null });
  });

  it("Given a cancel and a mark paid that both wait on the job's lock, when the paid mark is first, then the cancel answers 409 invoice_paid; when the cancel is first, the paid mark answers 409 invoice_canceled", async () => {
    const s = await shop();
    const one = await sent(s);
    const other = await sent(s);

    const [paid, cancelAfter] = await inOrderAtJobRow(db.admin, one.jobId, [
      () => pay(s, s.owner, one.invoice.id),
      () => cancel(s, s.owner, one.invoice),
    ]);
    const [dropped, payAfter] = await inOrderAtJobRow(db.admin, other.jobId, [
      () => cancel(s, s.owner, other.invoice),
      () => pay(s, s.owner, other.invoice.id),
    ]);

    const paidNow = await answer(paid as Response);
    await refused(cancelAfter as Response, 409, "invoice_paid");
    expect(await answer(await read(s, s.owner, one.invoice.id))).toEqual(paidNow);
    const canceledNow = await answer(dropped as Response);
    await refused(payAfter as Response, 409, "invoice_canceled");
    expect(canceledNow).toEqual(asCanceled(other.invoice));
    expect(await answer(await read(s, s.owner, other.invoice.id))).toEqual(canceledNow);
  });

  // Undo paid reads its row under the same lock, so it is here too (shape.md, Trap).
  it.each<[string, (s: Shop, invoice: Invoice) => Response | Promise<Response>]>([
    ["an edit", (s, { id, updatedAt }) => edit(s, s.owner, id, { ...myChanges, updatedAt })],
    ["an edit with no updatedAt", (s, { id }) => edit(s, s.owner, id, myChanges)],
    ["a send", (s, { id, updatedAt }) => send(s, s.owner, id, { updatedAt })],
    ["a send as paid", (s, { id }) => send(s, s.owner, id, { paymentMethod: "cash" })],
    ["a new version", (s, { id }) => revise(s, s.owner, id)],
    ["a mark paid", (s, { id }) => pay(s, s.owner, id)],
    [
      "a resend",
      (s, { id }) =>
        call(
          s.owner,
          "POST",
          `/v1/invoices/${id}/resend`,
          { businessId: s.businessId },
          randomUUID(),
        ),
    ],
    ["an undo of paid", (s, { id }) => undo(s, s.owner, id)],
  ])(
    "Given a delete and an edit, a send, a new version, a mark paid or a resend of the same draft that wait on the job's lock, when the delete is first, then the other answers 404 and writes nothing (%s)",
    async (_name, write) => {
      const s = await shop();
      const { jobId, invoice } = await draft(s, { note: "As it was" });
      const before = await savedIn(s);

      const [deleted, after] = await inOrderAtJobRow(db.admin, jobId, [
        () => cancel(s, s.owner, invoice),
        () => write(s, invoice),
      ]);

      await expectStatus(deleted as Response, 200);
      await refused(after as Response, 404, "not_found");
      const now = await savedIn(s);
      const [was] = before.invoices;
      expect(now).toEqual({
        ...before,
        invoices: [
          {
            row: {
              ...was?.row,
              deleted_at: expect.any(String),
              updated_at: expect.any(String),
            },
          },
        ],
      });
    },
  );

  it("Given two cancels at once with different keys, when both finish, then one works and the other answers 409 invoice_canceled; for a draft the other answers 404", async () => {
    const s = await shop();
    const again = { ...s.owner, app: db.app({ db: db.openDb(2) }) };
    const unpaid = await sent(s);
    const unsent = await draft(s);
    const both = ({ jobId, invoice }: { jobId: string; invoice: Invoice }) =>
      inOrderAtJobRow(db.admin, jobId, [
        () => cancel(s, s.owner, invoice),
        () => cancel(s, again, invoice),
      ]);

    const [first, second] = await both(unpaid);
    const [deleted, late] = await both(unsent);

    const dropped = await answer(first as Response);
    await refused(second as Response, 409, "invoice_canceled");
    expect(await answer(await read(s, s.owner, unpaid.invoice.id))).toEqual(dropped);
    expect(await answer(deleted as Response)).toBeNull();
    await refused(late as Response, 404, "not_found");
  });

  it("Given two creates at once after a cancel, when both finish, then one works and the other answers 409 invoice_exists", async () => {
    const s = await shop();
    const { jobId, invoice: old } = await canceled(s);

    const [first, second] = await inOrderAtJobRow(db.admin, jobId, [
      () => create(s, s.owner, jobId, { lines: exampleLines }),
      () => create(s, s.owner, jobId, { lines: exampleLines }),
    ]);

    expect(await answer(first as Response, 201)).toMatchObject({ number: old.number + 1 });
    await refused(second as Response, 409, "invoice_exists");
    expect(await countFor(s)).toBe(2);
  });

  it("Given an unpaid invoice, when a new version and a cancel of it wait on the job's lock, then the first wins: the cancel answers 409 not_newest, or the new version 409 invoice_canceled", async () => {
    const s = await shop();
    const one = await sent(s);
    const other = await sent(s);

    const [made, cancelAfter] = await inOrderAtJobRow(db.admin, one.jobId, [
      () => revise(s, s.owner, one.invoice.id),
      () => cancel(s, s.owner, one.invoice),
    ]);
    const [dropped, reviseAfter] = await inOrderAtJobRow(db.admin, other.jobId, [
      () => cancel(s, s.owner, other.invoice),
      () => revise(s, s.owner, other.invoice.id),
    ]);

    await answer(made as Response, 201);
    await refused(cancelAfter as Response, 409, "not_newest");
    await answer(dropped as Response);
    await refused(reviseAfter as Response, 409, "invoice_canceled");
    expect(await countFor(s)).toBe(3);
  });
});

describe("invoices: the same cancel again", () => {
  it("Given a cancel or a delete that landed, when it comes again with the same Idempotency-Key and body, then it answers 200 as the first time and changes nothing; with another updatedAt it answers 409 idempotency_key_reused", async () => {
    const s = await shop();
    const { invoice: unpaid } = await sent(s);
    const { invoice: unsent } = await draft(s);
    const [cancelKey, deleteKey] = [randomUUID(), randomUUID()];
    const first = await answer(await cancel(s, s.owner, unpaid, cancelKey));
    expect(await answer(await cancel(s, s.owner, unsent, deleteKey))).toBeNull();
    const before = await savedIn(s);

    const cancelAgain = await cancel(s, s.owner, unpaid, cancelKey);
    const deleteAgain = await cancel(s, s.owner, unsent, deleteKey);
    const updatedAt = "2026-12-01T00:00:00.000Z";
    const otherCancel = await cancel(s, s.owner, { ...unpaid, updatedAt }, cancelKey);
    const otherDelete = await cancel(s, s.owner, { ...unsent, updatedAt }, deleteKey);

    expect(await answer(cancelAgain)).toEqual(first);
    await expectStatus(deleteAgain, 200);
    expect(await deleteAgain.json()).toEqual({ invoice: null });
    await refused(otherCancel, 409, "idempotency_key_reused");
    await refused(otherDelete, 409, "idempotency_key_reused");
    expect(await savedIn(s)).toEqual(before);
  });

  it("Given a cancel refused with invoice_changed, when it comes with the new updatedAt and the same Idempotency-Key, then it works", async () => {
    const s = await shop();
    const { invoice } = await sent(s);
    const key = randomUUID();
    const old = { id: invoice.id, updatedAt: "2026-12-01T00:00:00.000Z" };
    await refused(await cancel(s, s.owner, old, key), 409, "invoice_changed");

    const response = await cancel(s, s.owner, invoice, key);

    expect(await answer(response)).toEqual(asCanceled(invoice));
  });

  it("Given a cancel with no updatedAt or no Idempotency-Key, when it is sent, then it answers 400 and nothing changes", async () => {
    const s = await shop();
    const { invoice } = await sent(s);
    const path = `/v1/invoices/${invoice.id}/cancel`;
    const { businessId } = s;
    const before = await savedIn(s);

    const answers = [
      await call(s.owner, "POST", path, { businessId }, randomUUID()),
      await call(s.owner, "POST", path, { businessId, updatedAt: null }, randomUUID()),
      await call(s.owner, "POST", path, { businessId, updatedAt: invoice.updatedAt }),
    ];

    expect(answers.map((one) => one.status)).toEqual([400, 400, 400]);
    expect(await savedIn(s)).toEqual(before);
  });
});

describe("invoices: cancel, permissions", () => {
  it("Given a tech assigned to the job, when they cancel its invoice or delete its draft, also their own, then they get 403 permission_denied and nothing changes", async () => {
    const s = await shop();
    const byOwner = [await sent(s), await draft(s)];
    for (const { jobId } of byOwner) await assign(s, jobId);
    const jobs = [await newJob(s), await newJob(s)];
    const byAnn: Invoice[] = [];
    for (const jobId of jobs) {
      await assign(s, jobId);
      byAnn.push(await answer(await create(s, s.ann, jobId, { lines: exampleLines }), 201));
    }
    byAnn[0] = await answer(await send(s, s.ann, byAnn[0]?.id ?? ""));
    const before = await savedIn(s);

    for (const invoice of [...byOwner.map((one) => one.invoice), ...byAnn]) {
      await refused(await cancel(s, s.ann, invoice), 403, "permission_denied");
    }

    expect(await savedIn(s)).toEqual(before);
  });

  it("Given an owner whose rights were taken away after their token was issued, when they cancel, or repeat a cancel with the same Idempotency-Key, then a tech now gets 403 and a removed person 404", async () => {
    const s = await shop();
    const fresh = [await sent(s), await draft(s)];
    const landed = [await sent(s), await draft(s)].map((one) => ({ ...one, key: randomUUID() }));
    for (const { invoice, key } of landed) {
      await expectStatus(await cancel(s, s.owner, invoice, key), 200);
    }
    for (const { jobId } of [...fresh, ...landed]) await ownerNowTechOf(s, jobId);
    const before = await savedIn(s);
    const all = async () => [
      ...(await Promise.all(fresh.map(({ invoice }) => cancel(s, s.owner, invoice)))),
      ...(await Promise.all(landed.map(({ invoice, key }) => cancel(s, s.owner, invoice, key)))),
    ];

    const asTech = await all();
    await ownerNowRemoved(s);
    const removed = await all();

    for (const response of asTech) await refused(response, 403, "permission_denied");
    for (const response of removed) await refused(response, 404, "not_found");
    expect(await savedIn(s)).toEqual(before);
  });

  it("Given an owner of business A, when they cancel business B's invoice or draft, with A's or B's id, then they get 404 both times and nothing changes", async () => {
    const a = await shop();
    const b = await shop();
    const theirs = [(await sent(b)).invoice, (await draft(b)).invoice];
    const before = await savedIn(b);

    for (const invoice of theirs) {
      await refused(await cancel(a, a.owner, invoice), 404, "not_found");
      await refused(await cancel(b, a.owner, invoice), 404, "not_found");
    }

    expect(await savedIn(b)).toEqual(before);
    // B's own owner can, so the 404 is about the business and not a missing route.
    for (const invoice of theirs) await expectStatus(await cancel(b, b.owner, invoice), 200);
  });
});
