// Spec: agent-os/specs/2026-12-24-0141-unpaid-in-job-lists (B564). Unpaid invoices in both job lists
// (`searchJobs`, `searchJobsTable`) and the Excel export. Runs with `pnpm test:db` on a real Postgres
// as a login copy of jovi_api, through the real routes. Who may call the door
// `documents.unpaid_invoices`, its index and the older arguments: supabase/tests/unpaid_in_job_lists.sql.
// Also jobs whose estimate waits (B594): agent-os/specs/2026-12-25-1830-web-estimate-waiting. Who may call
// `jobs.last_estimates`: supabase/tests/money_to_act_on.sql.
import { randomUUID } from "node:crypto";
import type {
  ApiError,
  Invoice,
  JobSearchPage,
  JobStatus,
  JobsTablePage,
  JobsTableRow,
  MoneyToActOn,
} from "@jovi/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFakeSpreadsheetWriter } from "../../../../integrations/spreadsheet";
import type { Db, Query } from "../../../../platform/db";
import { startTestDb, type TestDb } from "../../../../platform/testing";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

let db: TestDb;
// One pool for everyone: a pool per call runs Postgres out of connections in a file this long.
let pool: ReturnType<TestDb["openDb"]>;

beforeAll(async () => {
  db = await startTestDb();
  pool = db.openDb(4);
}, 120_000);

afterAll(async () => {
  await db?.stop();
});

// Each business sits in a zone where it is now early afternoon, as in jobs-table.routes.db.test.ts.
const utcHour = new Date().getUTCHours();
const offset = utcHour === 12 ? 1 : 12 - utcHour;
const middayZone = `Etc/GMT${offset > 0 ? "-" : "+"}${Math.abs(offset)}`; // POSIX: sign turned
const midnight = Math.floor((Date.now() + offset * HOUR) / DAY) * DAY - offset * HOUR;
/** A local time: days from today, and the hour. */
const local = (days: number, hour: number) => new Date(midnight + days * DAY + hour * HOUR);
/** The local date, days from today. */
const date = (days: number) =>
  new Date(midnight + days * DAY + offset * HOUR).toISOString().slice(0, 10);
const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000);

let phones = 0;
const newPhone = () => `+1555${String(6_640_000 + ++phones)}`;

interface Shop {
  businessId: string;
  owner: string;
}

const post = async (
  userId: string,
  path: string,
  body: unknown,
  app: ReturnType<TestDb["app"]> = db.app({ db: pool }),
) =>
  app.request(path, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${(await db.tokenFor(userId)).bearer}`,
      "idempotency-key": randomUUID(),
    },
    body: JSON.stringify(body),
  });

/** A business that can send an invoice, and its owner. */
async function newShop(): Promise<Shop> {
  const owner = await db.signUp(newPhone());
  const businessId = randomUUID();
  const created = await post(owner, "/v1/businesses", {
    id: businessId,
    name: "Key Pro",
    timeZone: "America/Chicago",
    tradePack: "locksmith",
  });
  expect(created.status).toBe(201);
  await db.admin`
    update identity.businesses
       set time_zone = ${middayZone}, phone = '+15125550100', address_street = '100 Congress Ave',
           address_city = 'Austin', address_region = 'TX', address_postal_code = '78701',
           address_country = 'US'
     where id = ${businessId}`;
  return { businessId, owner };
}

/** Puts a person in the business under an existing role. */
async function join(businessId: string, userId: string, roleKey: string) {
  await db.admin`
    insert into identity.memberships (business_id, user_id, role_id)
    select ${businessId}, ${userId}, id from identity.roles
     where business_id = ${businessId} and key = ${roleKey}`;
}

async function newTech(shop: Shop): Promise<string> {
  const id = await db.signUp(newPhone());
  await join(shop.businessId, id, "technician");
  return id;
}

/** A member who sees every job but may not close one. */
async function viewerOf(shop: Shop): Promise<string> {
  const id = await db.signUp(newPhone());
  await db.admin`
    insert into identity.roles (business_id, key, name) values (${shop.businessId}, 'office', 'Office')`;
  await db.admin`
    insert into identity.role_permissions (business_id, role_id, permission_key)
    select ${shop.businessId}, r.id, k
      from identity.roles r, unnest(array['job.view_all', 'customer.view']) k
     where r.business_id = ${shop.businessId} and r.key = 'office'`;
  await join(shop.businessId, id, "office");
  return id;
}

interface JobSeed {
  status?: JobStatus;
  start?: Date;
  /** When the status last changed; now when left out. */
  since?: Date;
  tech?: string;
  quoted?: number;
  /** Done jobs only. */
  amount?: number;
  address?: string;
}

let jobNumber = 5000;

function closing(status: JobStatus, start: Date, amount: number) {
  if (status === "canceled") return { closed_at: start, cancel_reason: "Changed mind" };
  if (status !== "done") return {};
  return {
    closed_at: start,
    amount_cents: amount,
    payment_method: "cash",
    paid_to: "business",
    tech_percent: 0,
    tech_share_cents: 0,
    business_share_cents: amount,
  };
}

/** One job written as it stands, triggers off. Done yesterday for $95.00 when nothing is said. */
async function addJob(shop: Shop, seed: JobSeed = {}): Promise<string> {
  const { status = "done", start = local(-1, 9), amount = 9500 } = seed;
  const id = randomUUID();
  await db.admin.begin(async (tx) => {
    await tx.unsafe("set local session_replication_role = replica");
    const [customer] = await tx<{ id: string }[]>`
      insert into customers.customers (business_id, phone, name, email, job_count)
      values (${shop.businessId}, '+15558880000', 'Grace Kim', 'grace@example.com', 1)
      on conflict (business_id, phone) where deleted_at is null and not passed do update set name = excluded.name
      returning id`;
    const [type] = await tx<{ id: string }[]>`
      select id from jobs.job_types where business_id = ${shop.businessId} order by id limit 1`;
    const row = {
      id,
      business_id: shop.businessId,
      customer_id: customer?.id,
      job_type_id: type?.id,
      address: seed.address ?? "7 Cedar Ct",
      created_by: shop.owner,
      created_at: new Date(start.getTime() - DAY),
      scheduled_at: start,
      status,
      status_changed_at: seed.since ?? new Date(),
      tech_id: seed.tech ?? null,
      quoted_price_cents: seed.quoted ?? null,
      number: ++jobNumber,
      duration_minutes: 60,
      ...closing(status, start, amount),
    };
    await tx`insert into jobs.jobs ${tx(row as Record<string, unknown>)}`;
  });
  return id;
}

type Status = Invoice["status"];
interface InvoiceSeed {
  /** Before tax. */
  subtotal?: number;
  /** 825 is 8.25%. */
  tax?: number;
  version?: number;
  previous?: string;
  number?: number;
}

let invoiceNumber = 1000;

/** One version of a job's invoice written as it stands. */
async function addInvoice(shop: Shop, jobId: string, status: Status, seed: InvoiceSeed = {}) {
  const { subtotal = 9500, tax = 0, version = 1, number = ++invoiceNumber } = seed;
  const id = randomUUID();
  const taxCents = Math.floor((subtotal * tax + 5000) / 10_000);
  const isPaid = status === "paid";
  const row = {
    id,
    business_id: shop.businessId,
    job_id: jobId,
    number,
    version,
    previous_version_id: seed.previous ?? null,
    status,
    tax_basis_points: tax,
    subtotal_cents: subtotal,
    tax_cents: taxCents,
    total_cents: subtotal + taxCents,
    created_by: shop.owner,
    ...(status !== "draft" && {
      sent_at: ago(120),
      business_name: "Key Pro",
      customer_name: "Grace Kim",
      job_address: "7 Cedar Ct",
      sent_to: "grace@example.com",
    }),
    ...(isPaid && { paid_at: ago(60), paid_by: shop.owner, payment_method: "check" }),
  };
  await db.admin.begin(async (tx) => {
    await tx.unsafe("set local session_replication_role = replica");
    await tx`insert into documents.invoices ${tx(row as Record<string, unknown>)}`;
    await tx`
      insert into documents.invoice_lines (business_id, invoice_id, position, text, quantity,
                                           unit_cents, total_cents)
      values (${shop.businessId}, ${id}, 1, 'Lock change', 1, ${subtotal}, ${subtotal})`;
  });
  return { id, number, totalCents: subtotal + taxCents };
}

/** A job with a sent invoice that nobody marked paid. */
async function addUnpaid(shop: Shop, job: JobSeed = {}, invoice: InvoiceSeed = {}) {
  const id = await addJob(shop, job);
  return { id, invoice: await addInvoice(shop, id, "sent", invoice) };
}

/** A write on an invoice through its own route. */
async function onInvoice(
  shop: Shop,
  invoiceId: string,
  action: "pay" | "undo-paid" | "revise" | "send",
  more: object = {},
) {
  const body = { businessId: shop.businessId, ...more };
  const response = await post(shop.owner, `/v1/invoices/${invoiceId}/${action}`, body);
  expect([200, 201], await response.clone().text()).toContain(response.status);
  return ((await response.json()) as { invoice: Invoice }).invoice;
}
const pay = (shop: Shop, id: string) => onInvoice(shop, id, "pay", { paymentMethod: "check" });

const LIST = "/v1/jobs/search";
const TABLE = "/v1/jobs-table/search";

async function read<T>(userId: string, path: string, body: object): Promise<T> {
  const response = await post(userId, path, body);
  expect(response.status, await response.clone().text()).toBe(200);
  return (await response.json()) as T;
}
const readList = (shop: Shop, body: object = {}, userId = shop.owner) =>
  read<JobSearchPage>(userId, LIST, { businessId: shop.businessId, ...body });
/** The table of an app that knows unpaid. */
const readTable = (shop: Shop, body: object = {}, userId = shop.owner) =>
  read<JobsTablePage>(userId, TABLE, {
    businessId: shop.businessId,
    withUnpaid: true,
    ...body,
  });

interface Page {
  items: { id: string }[];
  nextCursor: string | null;
}
async function everyPage<T extends Page>(readPage: (more: object) => Promise<T>): Promise<T[]> {
  const pages = [await readPage({})];
  for (let cursor = pages[0]?.nextCursor; cursor; cursor = pages.at(-1)?.nextCursor) {
    if (pages.length > 50) throw new Error("the pages never end");
    pages.push(await readPage({ cursor }));
  }
  return pages;
}

const ids = (page: Page) => page.items.map((item) => item.id);
const listTotals = (page: JobSearchPage) => page.totals[0];
function rowOf(page: JobsTablePage, id: string): JobsTableRow {
  const row = page.items.find((item) => item.id === id);
  if (!row) throw new Error(`job ${id} is not on the page`);
  return row;
}
const errorCode = async (response: Response) => ((await response.json()) as ApiError).error.code;

/** What each list says the job owes. */
async function owedOn(shop: Shop, jobId: string) {
  const [list, table] = [await readList(shop), await readTable(shop)];
  return {
    list: list.items.find((item) => item.id === jobId)?.unpaidInvoice,
    table: rowOf(table, jobId).unpaidInvoice,
  };
}
const both = <T>(value: T) => ({ list: value, table: value });

describe("Unpaid jobs: what is unpaid, in both lists", () => {
  it("Given a job with a sent invoice, when it is listed, then `unpaidInvoice` is that version's id, number and total with tax", async () => {
    const shop = await newShop();
    const { id, invoice } = await addUnpaid(shop, {}, { subtotal: 9500, tax: 825 });

    const owed = await owedOn(shop, id);

    expect(owed).toEqual(both({ id: invoice.id, number: invoice.number, totalCents: 10_284 }));
  });

  it("Given a job with no invoice, only a draft, or a paid one, then `unpaidInvoice` is null", async () => {
    const shop = await newShop();
    const none = await addJob(shop);
    const draft = await addJob(shop);
    await addInvoice(shop, draft, "draft");
    const paid = await addJob(shop);
    await addInvoice(shop, paid, "paid");

    for (const id of [none, draft, paid]) expect(await owedOn(shop, id)).toEqual(both(null));
  });

  it("Given a sent version 1 with a draft version 2, then `unpaidInvoice` is version 1; once version 2 is sent it is version 2", async () => {
    const shop = await newShop();
    const { id, invoice: first } = await addUnpaid(shop);
    const second = await onInvoice(shop, first.id, "revise");

    const before = await owedOn(shop, id);
    await onInvoice(shop, second.id, "send");
    const after = await owedOn(shop, id);

    expect(before).toEqual(both(first));
    expect(after).toEqual(both({ id: second.id, number: first.number, totalCents: 9500 }));
  });

  it("Given an invoice marked paid, then it is null; after Undo paid it is back", async () => {
    const shop = await newShop();
    const { id, invoice } = await addUnpaid(shop);

    await pay(shop, invoice.id);
    const paid = await owedOn(shop, id);
    await onInvoice(shop, invoice.id, "undo-paid");
    const undone = await owedOn(shop, id);

    expect(paid).toEqual(both(null));
    expect(undone).toEqual(both(invoice));
  });

  it("Given a sent invoice whose email failed, then it is unpaid", async () => {
    const shop = await newShop();
    const { id, invoice } = await addUnpaid(shop);
    await db.admin`update documents.invoices set email_failed_at = now() where id = ${invoice.id}`;

    const owed = await owedOn(shop, id);

    expect(owed).toEqual(both(invoice));
  });

  it("Given a sent invoice on an open job, or on a job canceled after the send, then it is unpaid", async () => {
    const shop = await newShop();
    const tech = await newTech(shop);
    const open = await addUnpaid(shop, { status: "accepted", start: local(1, 9), tech });
    const canceled = await addUnpaid(shop, { status: "canceled" });

    expect(await owedOn(shop, open.id)).toEqual(both(open.invoice));
    expect(await owedOn(shop, canceled.id)).toEqual(both(canceled.invoice));
  });

  it("Given a deleted invoice row, then the job is not unpaid", async () => {
    const shop = await newShop();
    const { id, invoice } = await addUnpaid(shop);
    await db.admin.begin(async (tx) => {
      await tx.unsafe("set local session_replication_role = replica");
      await tx`update documents.invoices set deleted_at = now() where id = ${invoice.id}`;
    });

    const owed = await owedOn(shop, id);
    const found = await readList(shop, { unpaid: true });

    expect(owed).toEqual(both(null));
    expect(ids(found)).toEqual([]);
  });
});

describe("Unpaid jobs: the filter and its total", () => {
  it("Given `unpaid: true`, when either list is read, then only unpaid jobs are listed and counted", async () => {
    const shop = await newShop();
    const { id } = await addUnpaid(shop);
    await addJob(shop);
    await addInvoice(shop, await addJob(shop), "paid");

    const list = await readList(shop, { unpaid: true });
    const table = await readTable(shop, { unpaid: true });

    expect([ids(list), listTotals(list)?.jobs]).toEqual([[id], 1]);
    expect([ids(table), table.totals.jobs]).toEqual([[id], 1]);
  });

  it("Given `unpaid: true` with another filter (dates, tech, text, statuses), then both must match", async () => {
    const shop = await newShop();
    const tech = await newTech(shop);
    const match = { start: local(-2, 9), tech, address: "2100 Ross Ave" };
    const { id } = await addUnpaid(shop, match);
    // Paid, but matching every other filter; and unpaid, but matching none.
    await addJob(shop, match);
    await addUnpaid(shop, { status: "canceled", start: local(-9, 9) });
    const others = [
      { from: local(-3, 0).toISOString(), to: local(-1, 0).toISOString() },
      { techIds: [tech] },
      { q: "ross" },
      { statuses: ["done"] },
    ];

    for (const other of others) {
      const list = await readList(shop, { unpaid: true, ...other });
      const table = await readTable(shop, { unpaid: true, ...other });

      expect([ids(list), listTotals(list)?.jobs]).toEqual([[id], 1]);
      expect([ids(table), table.totals.jobs]).toEqual([[id], 1]);
    }
  });

  it("Given more unpaid jobs than the limit, when every page of either list is read by its cursor, then each shows once", async () => {
    const shop = await newShop();
    const all: string[] = [];
    // Two at the same moment, so the start alone can't place them.
    for (const hour of [8, 9, 9, 10, 11]) {
      all.push((await addUnpaid(shop, { start: local(-1, hour) })).id);
      await addJob(shop, { start: local(-1, hour) });
    }
    const unpaid = { unpaid: true, limit: 2 };

    const list = await everyPage((more) => readList(shop, { ...unpaid, ...more }));
    const table = await everyPage((more) => readTable(shop, { ...unpaid, ...more }));

    expect(list.flatMap(ids).sort()).toEqual([...all].sort());
    expect(table.flatMap(ids).sort()).toEqual([...all].sort());
  });

  it("Given two unpaid jobs of 9500 and 10284 cents and a limit of 1, when the list is read, then `unpaidCents` is 19784 on every page", async () => {
    const shop = await newShop();
    await addUnpaid(shop);
    await addUnpaid(shop, {}, { tax: 825 });

    const pages = await everyPage((more) => readList(shop, { limit: 1, ...more }));

    expect(pages.map((page) => listTotals(page)?.unpaidCents)).toEqual([19_784, 19_784]);
  });

  it("Given a caller with two businesses, when the list is read without `businessId`, then each business has its own `unpaidCents`", async () => {
    const a = await newShop();
    const b = await newShop();
    await join(b.businessId, a.owner, "owner");
    await addUnpaid(a);
    await addUnpaid(b, {}, { tax: 825 });

    const page = await read<JobSearchPage>(a.owner, LIST, {});

    const owed = page.totals.map((line) => [line.businessId, line.jobs, line.unpaidCents]);
    expect(new Set(owed)).toEqual(
      new Set([
        [a.businessId, 1, 9500],
        [b.businessId, 1, 10_284],
      ]),
    );
  });

  it("Given matching jobs with none unpaid, then `unpaidCents` is 0", async () => {
    const shop = await newShop();
    await addJob(shop);
    await addInvoice(shop, await addJob(shop), "draft");

    const list = await readList(shop);
    const table = await readTable(shop);

    expect(listTotals(list)).toMatchObject({ jobs: 2, unpaidCents: 0 });
    expect(table.totals).toMatchObject({ jobs: 2, unpaidCents: 0 });
  });

  it("Given an unpaid done job, when the list is read, then `amountCents` of the row and of the totals are as before", async () => {
    const shop = await newShop();
    await addUnpaid(shop, { amount: 9500 }, { tax: 825 });

    const page = await readList(shop);

    expect(page.items[0]?.amountCents).toBe(9500);
    expect(page.totals).toEqual([
      { businessId: shop.businessId, jobs: 1, amountCents: 9500, taxCents: 0, unpaidCents: 10_284 },
    ]);
  });

  it("Given `unpaid: true`, when jobs are exported to Excel, then only unpaid jobs are in the file", async () => {
    const shop = await newShop();
    await addUnpaid(shop, { address: "1 Unpaid Way" });
    await addJob(shop, { address: "2 Paid Way" });
    const spreadsheet = createFakeSpreadsheetWriter();
    const app = db.app({ db: pool, spreadsheet });
    const body = { businessId: shop.businessId, unpaid: true };

    const response = await post(shop.owner, "/v1/exports/jobs", body, app);

    expect(response.status).toBe(200);
    const jobs = spreadsheet.built.at(-1)?.sheets.find((sheet) => sheet.name === "Jobs");
    expect(jobs?.rows).toHaveLength(1);
    expect(JSON.stringify(jobs?.rows)).toContain("1 Unpaid Way");
  });
});

describe("Unpaid jobs: the table with `withUnpaid`", () => {
  it("Given an unpaid done job, then `needsYou` is `unpaid`, it is in the Needs you group and not in its day", async () => {
    const shop = await newShop();
    const { id } = await addUnpaid(shop);

    const page = await readTable(shop);

    expect(rowOf(page, id)).toMatchObject({ needsYou: "unpaid", day: date(-1) });
    expect(page.groups).toEqual([{ day: null, jobs: 1, totalCents: 9500 }]);
  });

  it("Given an unpaid accepted job later today, then `needsYou` is null and it stays in its day", async () => {
    const shop = await newShop();
    const tech = await newTech(shop);
    const { id, invoice } = await addUnpaid(shop, {
      status: "accepted",
      start: local(0, 20),
      tech,
    });

    const page = await readTable(shop);

    expect(rowOf(page, id)).toMatchObject({ needsYou: null, unpaidInvoice: invoice });
    expect(page.groups.map((group) => group.day)).toEqual([date(0)]);
  });

  it("Given an unpaid canceled job, then `needsYou` is null", async () => {
    const shop = await newShop();
    const { id, invoice } = await addUnpaid(shop, { status: "canceled" });

    const page = await readTable(shop);

    expect(rowOf(page, id)).toMatchObject({ needsYou: null, unpaidInvoice: invoice });
    expect(page.needsYouJobs).toBe(0);
  });

  it("Given an unpaid job that is late, then `needsYou` is `late`", async () => {
    const shop = await newShop();
    const tech = await newTech(shop);
    const { id, invoice } = await addUnpaid(shop, { status: "accepted", start: ago(40), tech });

    const page = await readTable(shop);

    expect(rowOf(page, id)).toMatchObject({ needsYou: "late", unpaidInvoice: invoice });
  });

  /** Two jobs of each reason and two of today; in the order the table must show them. */
  async function everyReason(shop: Shop) {
    const tech = await newTech(shop);
    // Written out of order, so neither the ids nor the insert order can give the answer.
    const today = await addJob(shop, { start: local(0, 1) });
    const todayLater = await addJob(shop, { status: "accepted", start: local(0, 20), tech });
    const unpaidNew = (await addUnpaid(shop, { start: local(0, 0.5) })).id;
    const unpaidOld = (await addUnpaid(shop, { start: local(-9, 9) })).id;
    const unpaidMiddle = (await addUnpaid(shop, { start: local(-4, 9) })).id;
    const notClosed = await addJob(shop, { status: "arrived", start: local(-2, 9), tech });
    const noTech = await addJob(shop, { status: "new", start: local(2, 9) });
    const late = await addJob(shop, { status: "accepted", start: ago(40), tech });
    return [late, noTech, notClosed, unpaidOld, unpaidMiddle, unpaidNew, today, todayLater];
  }

  it("Given jobs of every reason, then the order is late, no tech, not closed, unpaid (oldest start first), then today", async () => {
    const shop = await newShop();
    const inOrder = await everyReason(shop);

    const page = await readTable(shop);

    expect(ids(page)).toEqual(inOrder);
    expect(page.items.map((item) => item.needsYou)).toEqual([
      "late",
      "no_tech",
      "not_closed",
      "unpaid",
      "unpaid",
      "unpaid",
      null,
      null,
    ]);
  });

  it("Given a page that ends inside the unpaid jobs, when the next page is read, then no job is missed or listed twice", async () => {
    const shop = await newShop();
    const inOrder = await everyReason(shop);

    // Five rows end between the second and the third unpaid job; one row ends at each.
    for (const limit of [5, 1]) {
      const pages = await everyPage((more) => readTable(shop, { limit, ...more }));

      expect(pages.flatMap(ids)).toEqual(inOrder);
    }
  });

  it("Given `needsYou: true`, then unpaid done jobs are listed too", async () => {
    const shop = await newShop();
    const { id } = await addUnpaid(shop);
    const noTech = await addJob(shop, { status: "new", start: local(1, 9) });
    await addJob(shop);

    const page = await readTable(shop, { needsYou: true });

    expect(ids(page)).toEqual([noTech, id]);
    expect(page.totals.jobs).toBe(2);
  });

  it("Given `unpaid: true`, `statuses` or `needsYou: true`, then `needsYouJobs` stays the same and counts unpaid done jobs", async () => {
    const shop = await newShop();
    await addUnpaid(shop);
    await addUnpaid(shop, { status: "canceled" });
    await addJob(shop, { status: "new", start: local(1, 9) });
    await addJob(shop);
    const count = async (body: object) => (await readTable(shop, body)).needsYouJobs;

    const counts = [
      await count({}),
      await count({ unpaid: true }),
      await count({ statuses: ["canceled"] }),
      await count({ needsYou: true }),
    ];

    expect(counts).toEqual([2, 2, 2, 2]);
  });
});

describe("Unpaid jobs: money", () => {
  /** The 8 jobs of design/v4/jobs-table.png, Grace Kim's invoice still unpaid. */
  async function designShop() {
    const shop = await newShop();
    const tech = await newTech(shop);
    const jobs: JobSeed[] = [
      { status: "new", start: local(0, 20), quoted: 15_000 }, // Kevin Brooks
      { status: "on_the_way", start: ago(40), since: ago(65), tech, quoted: 32_000 }, // Linda Park
      { start: local(0, 9), tech, amount: 24_000 }, // James Carter
      { start: local(0, 10.5), tech, amount: 18_500 }, // Sarah Miller
      { status: "accepted", start: local(0, 17.25), tech, quoted: 13_000 }, // Omar Haddad
      { status: "canceled", start: local(-1, 11), tech, quoted: 20_000 }, // Tom Becker
      { start: local(-1, 16.25), tech, amount: 41_000 }, // Ana Lopez
    ];
    for (const job of jobs) await addJob(shop, job);
    await addUnpaid(shop, { start: local(-3, 14), tech, amount: 9500 }); // Grace Kim
    return shop;
  }

  it("Given the 8 jobs of the design, then the totals are $1,530.00 total, $835.00 paid, $95.00 unpaid and $600.00 still to do, and Needs you is 3 jobs, $565.00", async () => {
    const shop = await designShop();

    const page = await readTable(shop);

    expect(page.totals).toEqual({
      jobs: 8,
      totalCents: 153_000,
      paidCents: 83_500,
      unpaidCents: 9500,
      stillToDoCents: 60_000,
    });
    expect(page.groups[0]).toEqual({ day: null, jobs: 3, totalCents: 56_500 });
    expect(page.needsYouJobs).toBe(3);
  });

  it("Given a done job of $95.00 with an unpaid invoice of $102.84, then 10284 is in `unpaidCents`, 0 in `paidCents`, and its group adds 10284", async () => {
    const shop = await newShop();
    await addUnpaid(shop, { amount: 9500 }, { tax: 825 });

    const page = await readTable(shop);

    expect(page.totals).toMatchObject({ unpaidCents: 10_284, paidCents: 0, totalCents: 10_284 });
    expect(page.groups).toEqual([{ day: null, jobs: 1, totalCents: 10_284 }]);
  });

  it("Given that invoice is marked paid, then `unpaidCents` drops by 10284 and `paidCents` grows by 9500", async () => {
    const shop = await newShop();
    const { invoice } = await addUnpaid(shop, { amount: 9500 }, { tax: 825 });
    await addUnpaid(shop, { amount: 4000 }, { subtotal: 4000 });
    await addJob(shop, { amount: 7000 });

    const before = (await readTable(shop)).totals;
    await pay(shop, invoice.id);
    const after = (await readTable(shop)).totals;

    expect(before).toMatchObject({ unpaidCents: 14_284, paidCents: 7000 });
    expect(after).toMatchObject({ unpaidCents: 4000, paidCents: 16_500 });
  });

  it("Given an unpaid open job with a quote, then its invoice total is in `unpaidCents` and its quote is not in `stillToDoCents`", async () => {
    const shop = await newShop();
    const tech = await newTech(shop);
    const start = local(1, 9);
    await addUnpaid(shop, { status: "accepted", start, tech, quoted: 13_000 });
    await addJob(shop, { status: "accepted", start, tech, quoted: 5000 });

    const { totals } = await readTable(shop);

    expect(totals).toMatchObject({ unpaidCents: 9500, stillToDoCents: 5000, totalCents: 14_500 });
  });

  it("Given an unpaid canceled job, then its invoice total is in `unpaidCents`", async () => {
    const shop = await newShop();
    await addUnpaid(shop, { status: "canceled", quoted: 20_000 });

    const page = await readTable(shop);

    expect(page.totals).toEqual({
      jobs: 1,
      totalCents: 9500,
      paidCents: 0,
      unpaidCents: 9500,
      stillToDoCents: 0,
    });
    expect(page.groups).toEqual([{ day: date(-1), jobs: 1, totalCents: 9500 }]);
  });

  it("Given a done job with no invoice or only a draft, then its amount is in `paidCents`", async () => {
    const shop = await newShop();
    await addJob(shop, { amount: 7000 });
    await addInvoice(shop, await addJob(shop, { amount: 4000 }), "draft");

    const { totals } = await readTable(shop);

    expect(totals).toMatchObject({ paidCents: 11_000, unpaidCents: 0, totalCents: 11_000 });
  });

  it("Given an unpaid invoice of $0.00, then the job is unpaid and adds 0", async () => {
    const shop = await newShop();
    const { id, invoice } = await addUnpaid(shop, { amount: 9500 }, { subtotal: 0 });

    const page = await readTable(shop, { unpaid: true });

    expect(rowOf(page, id)).toMatchObject({ needsYou: "unpaid", unpaidInvoice: invoice });
    expect(page.totals).toMatchObject({ jobs: 1, totalCents: 0, paidCents: 0, unpaidCents: 0 });
  });

  it("Given every page, then the groups add up to `totalCents`, which is `paidCents` plus `unpaidCents` plus `stillToDoCents`", async () => {
    const shop = await designShop();
    await addUnpaid(shop, { status: "canceled" }, { tax: 825 });

    const pages = await everyPage((more) => readTable(shop, { limit: 3, ...more }));

    // A group cut by a page comes again with the same numbers: count it once.
    const groups = new Map(pages.flatMap((page) => page.groups).map((group) => [group.day, group]));
    const sum = [...groups.values()].reduce((all, group) => all + group.totalCents, 0);
    for (const { totals } of pages) {
      expect(totals.totalCents).toBe(sum);
      expect(totals.unpaidCents).toBe(9500 + 10_284);
      expect(totals.paidCents + totals.unpaidCents + totals.stillToDoCents).toBe(sum);
    }
  });
});

describe("Unpaid jobs: older apps", () => {
  it("Given no `withUnpaid`, when a business has an unpaid done job, then `needsYou` is null, it is in its day, its amount is in `paidCents` and `unpaidCents` is 0", async () => {
    const shop = await newShop();
    const { id } = await addUnpaid(shop, { amount: 9500 }, { tax: 825 });

    const page = await readTable(shop, { withUnpaid: undefined });

    expect(rowOf(page, id).needsYou).toBeNull();
    expect(page.groups).toEqual([{ day: date(-1), jobs: 1, totalCents: 9500 }]);
    expect(page.totals).toEqual({
      jobs: 1,
      totalCents: 9500,
      paidCents: 9500,
      unpaidCents: 0,
      stillToDoCents: 0,
    });
    expect(page.needsYouJobs).toBe(0);
  });

  it("Given Today, when a business has an unpaid done job, then its reasons and count do not change", async () => {
    const shop = await newShop();
    const { id } = await addUnpaid(shop, { start: local(0, 1) });
    await addJob(shop, { status: "new", start: local(0, 20) });
    const { bearer } = await db.tokenFor(shop.owner);

    const response = await db.app({ db: pool }).request(`/v1/board?businessId=${shop.businessId}`, {
      headers: { authorization: `Bearer ${bearer}` },
    });

    expect(response.status).toBe(200);
    const today = (await response.json()) as {
      needsYou: { reason: string }[];
      needsYouCount: number;
    };
    expect(today.needsYou.map((item) => item.reason)).toEqual(["no_tech"]);
    expect(today.needsYouCount).toBe(1);
    // The control: the table does say it.
    expect(rowOf(await readTable(shop), id).needsYou).toBe("unpaid");
  });
});

describe("Unpaid jobs: permissions", () => {
  it("Given a tech, when they read the list, then their own unpaid job has `unpaidInvoice`, and another tech's unpaid job is not listed, counted or added to `unpaidCents`", async () => {
    const shop = await newShop();
    const [mike, dani] = [await newTech(shop), await newTech(shop)];
    const own = await addUnpaid(shop, { tech: mike });
    await addUnpaid(shop, { tech: dani }, { tax: 825 });
    await addUnpaid(shop);

    for (const filter of [{}, { unpaid: true }]) {
      const page = await readList(shop, filter, mike);

      expect(page.items.map((item) => [item.id, item.unpaidInvoice])).toEqual([
        [own.id, own.invoice],
      ]);
      expect(listTotals(page)).toMatchObject({ jobs: 1, unpaidCents: 9500 });
    }
  });

  it("Given a tech, when they read the table with `unpaid: true`, then the answer is 403 `permission_denied`", async () => {
    const shop = await newShop();
    const tech = await newTech(shop);
    const { id } = await addUnpaid(shop, { tech });
    await addJob(shop, { tech });

    const response = await post(tech, TABLE, { businessId: shop.businessId, unpaid: true });

    expect(response.status).toBe(403);
    expect(await errorCode(response)).toBe("permission_denied");
    // The control: the owner's same ask finds it.
    expect(ids(await readTable(shop, { unpaid: true }))).toEqual([id]);
  });

  /** Neither list tells this caller that the shop's one job, done for $95.00, is unpaid. */
  async function expectNothingUnpaid(shop: Shop, id: string, userId: string) {
    const [list, table] = [await readList(shop, {}, userId), await readTable(shop, {}, userId)];
    const found = await readList(shop, { unpaid: true }, userId);
    const foundInTable = await readTable(shop, { unpaid: true }, userId);

    expect(list.items.map((item) => [item.id, item.unpaidInvoice])).toEqual([[id, null]]);
    expect(listTotals(list)).toMatchObject({ jobs: 1, amountCents: 9500, unpaidCents: 0 });
    expect(rowOf(table, id)).toMatchObject({ needsYou: null, unpaidInvoice: null });
    expect(table.totals).toMatchObject({ jobs: 1, paidCents: 9500, unpaidCents: 0 });
    expect(table.needsYouJobs).toBe(0);
    expect([found.items, found.totals]).toEqual([[], []]);
    expect([foundInTable.items, foundInTable.totals.jobs]).toEqual([[], 0]);
  }

  it("Given `job.view_all` without `job.close`, then `unpaidInvoice` is null, `unpaid: true` finds nothing, `unpaidCents` is 0 and a done job counts as paid", async () => {
    const shop = await newShop();
    const viewer = await viewerOf(shop);
    const { id } = await addUnpaid(shop);

    await expectNothingUnpaid(shop, id, viewer);
  });

  it("Given a caller who lost `job.close` after the token was issued, then the same", async () => {
    const shop = await newShop();
    const { id, invoice } = await addUnpaid(shop);
    const { bearer } = await db.tokenFor(shop.owner);
    const app = db.app({ db: pool });
    const ask = async (path: string, more: object = {}) => {
      const response = await app.request(path, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${bearer}` },
        body: JSON.stringify({ businessId: shop.businessId, ...more }),
      });
      expect(response.status).toBe(200);
      return response.json();
    };
    const before = (await ask(LIST)) as JobSearchPage;
    await db.admin`
      update identity.role_permissions set deleted_at = now()
       where business_id = ${shop.businessId} and permission_key = 'job.close'`;

    // The same token as before the change.
    const list = (await ask(LIST)) as JobSearchPage;
    const found = (await ask(LIST, { unpaid: true })) as JobSearchPage;
    const table = (await ask(TABLE, { withUnpaid: true })) as JobsTablePage;

    expect(before.items[0]?.unpaidInvoice).toEqual(invoice);
    expect(list.items[0]?.unpaidInvoice).toBeNull();
    expect(listTotals(list)?.unpaidCents).toBe(0);
    expect(found.items).toEqual([]);
    expect(rowOf(table, id)).toMatchObject({ needsYou: null, unpaidInvoice: null });
    expect(table.totals).toMatchObject({ paidCents: 9500, unpaidCents: 0 });
  });

  it("Given an owner of business A who is a tech in B, when they read the list, then B shows only their own unpaid jobs", async () => {
    const [a, b] = [await newShop(), await newShop()];
    await join(b.businessId, a.owner, "technician");
    const inA = await addUnpaid(a);
    const ownInB = await addUnpaid(b, { tech: a.owner }, { tax: 825 });
    await addUnpaid(b);
    await addUnpaid(b, { tech: await newTech(b) });

    const page = await read<JobSearchPage>(a.owner, LIST, { unpaid: true });

    expect(ids(page).sort()).toEqual([inA.id, ownInB.id].sort());
    const ofB = page.totals.find((line) => line.businessId === b.businessId);
    expect(ofB).toMatchObject({ jobs: 1, unpaidCents: 10_284 });
  });

  it("Given an owner of business A, when they ask for business B with `unpaid: true`, then the answer is 404 `not_found`", async () => {
    const [a, b] = [await newShop(), await newShop()];
    const { id } = await addUnpaid(b);
    await addJob(b);

    for (const path of [LIST, TABLE]) {
      const response = await post(a.owner, path, { businessId: b.businessId, unpaid: true });

      expect(response.status).toBe(404);
      expect(await errorCode(response)).toBe("not_found");
    }
    // The control: the owner of B finds just that one.
    expect(ids(await readList(b, { unpaid: true }))).toEqual([id]);
  });

  it("Given unpaid invoices in business B, when the owner of A reads either list, then no row or total of A holds them", async () => {
    const [a, b] = [await newShop(), await newShop()];
    const own = await addUnpaid(a);
    const plain = await addJob(a, { amount: 7000 });
    await addUnpaid(b, {}, { tax: 825 });

    const list = await read<JobSearchPage>(a.owner, LIST, {});
    const table = await readTable(a);

    expect(list.totals).toEqual([
      { businessId: a.businessId, jobs: 2, amountCents: 16_500, taxCents: 0, unpaidCents: 9500 },
    ]);
    expect(table.totals).toMatchObject({ jobs: 2, paidCents: 7000, unpaidCents: 9500 });
    for (const page of [list, table]) {
      const owed = new Map(page.items.map((item) => [item.id, item.unpaidInvoice]));
      expect(owed).toEqual(
        new Map([
          [own.id, own.invoice],
          [plain, null],
        ]),
      );
    }
  });
});

interface EstimateSeed {
  status?: "draft" | "sent" | "approved" | "declined" | "replaced";
  cents?: number;
  /** Days ago; a draft has none. */
  sent?: number;
  version?: number;
}
let estimateNumber = 1000;

/** One version of a job's estimate written as it stands: sent yesterday for $430.00, no answer yet. */
async function addEstimate(shop: Shop, jobId: string, seed: EstimateSeed = {}) {
  const { status = "sent", cents = 43_000, sent = 1, version = 1 } = seed;
  const sentAt = new Date(Date.now() - sent * DAY);
  const row = {
    business_id: shop.businessId,
    job_id: jobId,
    number: ++estimateNumber,
    version,
    previous_version_id: version > 1 ? randomUUID() : null,
    status,
    tax_basis_points: 0,
    valid_days: 14,
    subtotal_cents: cents,
    tax_cents: 0,
    total_cents: cents,
    created_by: shop.owner,
    ...(status !== "draft" && {
      sent_at: sentAt,
      valid_until: new Date(sentAt.getTime() + 14 * DAY),
    }),
    ...((status === "approved" || status === "declined") && {
      decided_at: new Date(),
      decided_how: "email_link",
    }),
  };
  await db.admin.begin(async (tx) => {
    await tx.unsafe("set local session_replication_role = replica");
    await tx`insert into jobs.estimates ${tx(row as Record<string, unknown>)}`;
  });
}

const TOMORROW: JobSeed = { status: "accepted", start: local(1, 9) };
/** An open job of tomorrow whose sent estimate has no answer. */
async function addWaiting(shop: Shop, job: JobSeed = {}, estimate: EstimateSeed = {}) {
  const id = await addJob(shop, { ...TOMORROW, ...job });
  await addEstimate(shop, id, estimate);
  return id;
}
const readWaiting = (shop: Shop, body: object = {}, userId = shop.owner) =>
  readTable(shop, { estimateWaiting: true, ...body }, userId);
const waitingRows = (page: JobsTablePage) =>
  page.items.map((item) => [item.id, item.waitingEstimateCents]);
const NOTHING = { jobs: 0, totalCents: 0, paidCents: 0, unpaidCents: 0, stillToDoCents: 0 };

describe("Estimate waiting: the same jobs as the card", () => {
  it("Given sent estimates of every result, when the filter is on, then the jobs and `totalCents` are the count and money of `getMoneyToActOn`'s waiting row, to the cent", async () => {
    const shop = await newShop();
    const waiting = [
      await addWaiting(shop, {}, { cents: 43_001 }),
      await addWaiting(shop, { status: "new" }, { cents: 12_345 }),
    ];
    await addWaiting(shop, {}, { status: "approved" });
    await addWaiting(shop, {}, { status: "declined" });
    await addWaiting(shop, { status: "done", start: local(-1, 9) });
    await addWaiting(shop, { status: "canceled", start: local(-1, 9) });
    const { bearer } = await db.tokenFor(shop.owner);

    const card = await db
      .app({ db: pool })
      .request(`/v1/insights/money-to-act-on?businessId=${shop.businessId}`, {
        headers: { authorization: `Bearer ${bearer}` },
      });
    const page = await readWaiting(shop);

    expect(card.status).toBe(200);
    const { estimates } = (await card.json()) as MoneyToActOn;
    const row = estimates.results.find((one) => one.result === "waiting");
    expect(row).toMatchObject({ estimates: 2, totalCents: 55_346 });
    expect(ids(page).sort()).toEqual(waiting.sort());
    expect([page.totals.jobs, page.totals.totalCents]).toEqual([row?.estimates, row?.totalCents]);
  });

  it("Given 11 sent estimates that all wait, then the job of the one sent longest ago is not listed", async () => {
    const shop = await newShop();
    const oldest = await addWaiting(shop, {}, { sent: 30 });
    const others: string[] = [];
    for (let sent = 1; sent <= 10; sent++) others.push(await addWaiting(shop, {}, { sent }));

    const page = await readWaiting(shop);

    expect(ids(page)).not.toContain(oldest);
    expect(ids(page).sort()).toEqual(others.sort());
  });

  it("Given a draft, approved or declined estimate, or a job that is done or canceled, then the job is not listed", async () => {
    const shop = await newShop();
    const waiting = await addWaiting(shop);
    for (const status of ["draft", "approved", "declined"] as const) {
      await addWaiting(shop, {}, { status });
    }
    for (const status of ["done", "canceled"] as const) await addWaiting(shop, { status });

    expect(ids(await readWaiting(shop))).toEqual([waiting]);
  });

  it("Given a waiting estimate past its valid until date, then the job is listed", async () => {
    const shop = await newShop();
    const expired = await addWaiting(shop, {}, { sent: 60 });
    await addJob(shop, TOMORROW);

    expect(ids(await readWaiting(shop))).toEqual([expired]);
  });

  it("Given an estimate sent in 3 versions, then the job is listed once, with the newest sent version's total", async () => {
    const shop = await newShop();
    const id = await addWaiting(shop, {}, { status: "replaced", cents: 100, sent: 3 });
    await addEstimate(shop, id, { status: "replaced", cents: 200, sent: 2, version: 2 });
    await addEstimate(shop, id, { cents: 300, version: 3 });

    const page = await readWaiting(shop);

    expect(waitingRows(page)).toEqual([[id, 300]]);
    expect(page.totals).toMatchObject({ jobs: 1, totalCents: 300 });
  });

  it("Given a sent estimate with a newer draft, then the job is listed with the sent one's total", async () => {
    const shop = await newShop();
    const id = await addWaiting(shop, {}, { cents: 100 });
    await addEstimate(shop, id, { status: "draft", cents: 200, version: 2 });

    expect(waitingRows(await readWaiting(shop))).toEqual([[id, 100]]);
  });

  it("Given no sent estimate, then no job is listed and every total is 0", async () => {
    const shop = await newShop();
    await addJob(shop, { ...TOMORROW, quoted: 40_000 });
    await addUnpaid(shop);

    const page = await readWaiting(shop);

    expect(page).toMatchObject({ items: [], groups: [], totals: NOTHING });
  });
});

describe("Estimate waiting: money", () => {
  it.each([
    ["on a job quoted at 40000", { quoted: 40_000 }],
    ["and that job has no quote", {}],
  ])(
    "Given a waiting estimate of 43000 cents %s, when the filter is on, then `waitingEstimateCents` is 43000 and 43000 is in `stillToDoCents` and its group",
    async (_, quote) => {
      const shop = await newShop();
      const id = await addWaiting(shop, quote);

      const page = await readWaiting(shop);

      expect(waitingRows(page)).toEqual([[id, 43_000]]);
      expect(page.totals).toEqual({
        ...NOTHING,
        jobs: 1,
        totalCents: 43_000,
        stillToDoCents: 43_000,
      });
      expect(page.groups).toEqual([{ day: date(1), jobs: 1, totalCents: 43_000 }]);
    },
  );

  it("Given that job also has an unpaid invoice, then 43000 counts once, in `stillToDoCents`, and `unpaidCents` is 0", async () => {
    const shop = await newShop();
    const id = await addWaiting(shop, { quoted: 40_000 });
    await addInvoice(shop, id, "sent");

    const { totals, groups } = await readWaiting(shop);

    expect(totals).toEqual({ ...NOTHING, jobs: 1, totalCents: 43_000, stillToDoCents: 43_000 });
    expect(groups).toEqual([{ day: date(1), jobs: 1, totalCents: 43_000 }]);
  });

  it("Given a waiting estimate of $0.00, then the job is listed and adds 0", async () => {
    const shop = await newShop();
    const id = await addWaiting(shop, { quoted: 40_000 }, { cents: 0 });

    const page = await readWaiting(shop);

    expect(waitingRows(page)).toEqual([[id, 0]]);
    expect(page.totals).toEqual({ ...NOTHING, jobs: 1 });
  });

  // Holds today too: a guard.
  it("Given no filter, then rows have no `waitingEstimateCents` and groups and totals are as before", async () => {
    const shop = await newShop();
    const id = await addWaiting(shop, { quoted: 40_000 });

    const page = await readTable(shop);

    expect(rowOf(page, id)).not.toHaveProperty("waitingEstimateCents");
    expect(page.totals).toEqual({
      ...NOTHING,
      jobs: 1,
      totalCents: 40_000,
      stillToDoCents: 40_000,
    });
    expect(page.groups).toEqual([{ day: date(1), jobs: 1, totalCents: 40_000 }]);
  });
});

describe("Estimate waiting: other filters and pages", () => {
  it("Given the filter with a tech, a text or statuses, then both must match", async () => {
    const shop = await newShop();
    const tech = await newTech(shop);
    const match = { tech, address: "2100 Ross Ave" };
    const id = await addWaiting(shop, match);
    // Matching every other filter but not waiting; and waiting, but matching none.
    await addJob(shop, { ...TOMORROW, ...match });
    await addWaiting(shop, { status: "new" });

    for (const other of [{ techIds: [tech] }, { q: "ross" }, { statuses: ["accepted"] }]) {
      const page = await readWaiting(shop, other);

      expect([other, ids(page), page.totals.jobs]).toEqual([other, [id], 1]);
    }
  });

  it("Given more waiting jobs than the limit, when every page is read by its cursor, then each shows once and the totals are the same on every page", async () => {
    const shop = await newShop();
    const all: string[] = [];
    // Two at the same moment, so the start alone can't place them.
    for (const hour of [8, 9, 9, 10, 11]) {
      all.push(await addWaiting(shop, { start: local(1, hour) }, { cents: 1000 * hour }));
      await addJob(shop, { ...TOMORROW, start: local(1, hour) });
    }

    const pages = await everyPage((more) => readWaiting(shop, { limit: 2, ...more }));

    expect(pages.flatMap(ids).sort()).toEqual(all.sort());
    const totals = { ...NOTHING, jobs: 5, totalCents: 47_000, stillToDoCents: 47_000 };
    expect(pages.map((page) => page.totals)).toEqual([totals, totals, totals]);
  });

  it("Given the filter, then `needsYouJobs` counts only waiting jobs and `allJobs` counts every job", async () => {
    const shop = await newShop();
    // Two with no tech need you, one of them waits; a third waits and needs nothing.
    await addWaiting(shop, { status: "new" });
    await addJob(shop, { ...TOMORROW, status: "new" });
    await addWaiting(shop);

    const page = await readWaiting(shop);

    expect([page.totals.jobs, page.needsYouJobs, page.allJobs]).toEqual([2, 1, 3]);
  });
});

describe("Estimate waiting: permissions", () => {
  it("Given a tech, when they ask with the filter, then the answer is 403 `permission_denied`", async () => {
    const shop = await newShop();
    const tech = await newTech(shop);
    const id = await addWaiting(shop, { tech });
    await addJob(shop, { ...TOMORROW, tech });

    const body = { businessId: shop.businessId, estimateWaiting: true };
    const response = await post(tech, TABLE, body);

    expect(response.status).toBe(403);
    expect(await errorCode(response)).toBe("permission_denied");
    // The control: the owner's same ask finds it.
    expect(ids(await readWaiting(shop))).toEqual([id]);
  });

  it("Given `job.view_all` without `job.close`, also when lost after the token was issued, then no job is listed and the totals are 0", async () => {
    const shop = await newShop();
    const viewer = await viewerOf(shop);
    const id = await addWaiting(shop, { quoted: 40_000 });
    const { bearer } = await db.tokenFor(shop.owner);
    const app = db.app({ db: pool });
    const askWithToken = async () => {
      const response = await app.request(TABLE, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${bearer}` },
        body: JSON.stringify({ businessId: shop.businessId, estimateWaiting: true }),
      });
      expect(response.status).toBe(200);
      return (await response.json()) as JobsTablePage;
    };

    const asViewer = await readWaiting(shop, {}, viewer);
    const before = await askWithToken();
    await db.admin`
      update identity.role_permissions set deleted_at = now()
       where business_id = ${shop.businessId} and permission_key = 'job.close'`;
    const after = await askWithToken();

    expect(waitingRows(before)).toEqual([[id, 43_000]]);
    for (const page of [asViewer, after]) {
      expect(page).toMatchObject({ items: [], groups: [], totals: NOTHING });
    }
  });

  it("Given waiting estimates in business B, when the owner of A asks for A, then none of B is listed or added; when they ask for B, then 404 `not_found`", async () => {
    const [a, b] = [await newShop(), await newShop()];
    const own = await addWaiting(a, {}, { cents: 100, sent: 30 });
    await addJob(a, TOMORROW);
    // Ten newer ones: were they counted together, A's own would be the 11th.
    for (let sent = 1; sent <= 10; sent++) await addWaiting(b, {}, { sent });

    const page = await readWaiting(a);
    const asked = { businessId: b.businessId, estimateWaiting: true };
    const other = await post(a.owner, TABLE, asked);

    expect(waitingRows(page)).toEqual([[own, 100]]);
    expect(page.totals).toEqual({ ...NOTHING, jobs: 1, totalCents: 100, stillToDoCents: 100 });
    expect(other.status).toBe(404);
    expect(await errorCode(other)).toBe("not_found");
  });
});

describe("Unpaid jobs: cost", () => {
  /** How often this transaction read documents.invoices: per index, and by a full scan. */
  async function readsOfInvoices(query: Query) {
    const rows = await query<{ name: string; reads: string }>(
      `select i.indexrelid::regclass::text as name,
              pg_stat_get_xact_numscans(i.indexrelid)::text as reads
         from pg_index i where i.indrelid = 'documents.invoices'::regclass
        union all
       select 'full scan', pg_stat_get_xact_numscans('documents.invoices'::regclass)::text`,
    );
    return new Map(rows.map((row) => [row.name, Number(row.reads)]));
  }

  const readsOfEstimates = async (query: Query) => {
    const [row] = await query<{ reads: number }>(
      `select (pg_stat_get_xact_numscans('jobs.estimates'::regclass)
               + (select coalesce(sum(pg_stat_get_xact_numscans(i.indexrelid)), 0)
                    from pg_index i where i.indrelid = 'jobs.estimates'::regclass))::int as reads`,
    );
    return row?.reads ?? Number.NaN;
  };

  it("Given no `estimateWaiting`, when the table is read, then no estimate is read", async () => {
    const shop = await newShop();
    await addWaiting(shop);
    const real = db.openDb(1);
    let reads = Number.NaN;
    const counting: Db = {
      ...real,
      asCaller: (userId, work) =>
        real.asCaller(userId, async (query) => {
          const before = await readsOfEstimates(query);
          const answer = await work(query);
          reads = (await readsOfEstimates(query)) - before;
          return answer;
        }),
    };
    const app = db.app({ db: counting });
    const readsWith = async (more: object) => {
      const response = await post(shop.owner, TABLE, { businessId: shop.businessId, ...more }, app);
      expect(response.status).toBe(200);
      return reads;
    };

    expect(await readsWith({})).toBe(0);
    // The control: the counter sees the read the filter makes.
    expect(await readsWith({ estimateWaiting: true })).toBeGreaterThan(0);
  });

  /** 20 businesses with 500 jobs each, the shop one of them; nine in ten invoices are paid or replaced. */
  async function seedMany(shop: Shop) {
    const [type] = await db.admin<{ id: string }[]>`
      select id from jobs.job_types where business_id = ${shop.businessId} limit 1`;
    await db.admin.begin(async (tx) => {
      await tx.unsafe("set local session_replication_role = replica");
      await tx`
        insert into jobs.jobs (id, business_id, customer_id, job_type_id, status, address,
                               scheduled_at, created_by, created_at, number, duration_minutes)
        select gen_random_uuid(),
               case b when 1 then ${shop.businessId}::uuid else md5('unpaid ' || b)::uuid end,
               gen_random_uuid(), ${type?.id ?? null}::uuid, 'done', n || ' Main St',
               now() - make_interval(days => n % 100), ${shop.owner}::uuid,
               now() - make_interval(days => n % 100), 200000 + n, 60
          from generate_series(1, 20) b, generate_series(1, 500) n`;
      await tx`
        insert into documents.invoices (business_id, job_id, number, version, status,
                                        tax_basis_points, subtotal_cents, tax_cents, total_cents,
                                        created_by, sent_at, business_name, paid_at, paid_by,
                                        payment_method)
        select j.business_id, j.id, j.number, 1, s.status, 0, 9500, 0, 9500, ${shop.owner}::uuid,
               now(), 'Key Pro', case when s.status = 'paid' then now() end,
               case when s.status = 'paid' then ${shop.owner}::uuid end,
               case when s.status = 'paid' then 'cash' end
          from jobs.jobs j,
               lateral (select case when j.number % 50 = 0 then 'sent'
                                    when j.number % 10 = 1 then 'replaced' else 'paid' end) s(status)
         where j.number between 200001 and 200500`;
    });
    await db.admin`analyze jobs.jobs`;
    await db.admin`analyze documents.invoices`;
  }

  it("Given a search over many jobs, when either list runs, then the unpaid door is called once, not per job, and `documents.invoices` is read only through `invoices_one_unpaid`", async () => {
    const shop = await newShop();
    await seedMany(shop);
    const real = db.openDb(1);
    let reads: [string, number][] = [];
    const counting: Db = {
      ...real,
      asCaller: (userId, work) =>
        real.asCaller(userId, async (query) => {
          const before = await readsOfInvoices(query);
          const answer = await work(query);
          const after = await readsOfInvoices(query);
          reads = [...after]
            .map(([name, count]): [string, number] => [name, count - (before.get(name) ?? 0)])
            .filter(([, count]) => count > 0);
          return answer;
        }),
    };
    const app = db.app({ db: counting });

    for (const path of [LIST, TABLE]) {
      for (const more of [{}, { unpaid: true }, { q: "main" }]) {
        const body = { businessId: shop.businessId, limit: 100, ...more };
        const response = await post(shop.owner, path, body, app);

        expect(response.status).toBe(200);
        // One read of one business's few unpaid rows, whatever the number of jobs.
        expect([path, more, reads]).toEqual([path, more, [["documents.invoices_one_unpaid", 1]]]);
      }
    }
  }, 60_000);
});
