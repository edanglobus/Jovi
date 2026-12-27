// Spec: agent-os/specs/2026-12-14-2130-search-filters (B24). Runs with `pnpm test:db` on a real
// Postgres as a login copy of jovi_api: who sees which job through the real route, and the speed
// line of v0-acceptance (10,000 jobs, under 1 second). The scenario rules are in
// supabase/tests/job_search.sql.
// The cancel reason filter (B497, agent-os/specs/2026-12-23-1230-filter-cancel-reason) is below,
// for both job lists and the export.
import { randomUUID } from "node:crypto";
import {
  type ApiError,
  cancelKinds,
  type JobSearchPage,
  type JobSearchRow,
  monthBounds,
  type OwnerInsights,
} from "@jovi/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFakeSpreadsheetWriter } from "../../../../integrations/spreadsheet";
import { startTestDb, type TestDb } from "../../../../platform/testing";

let db: TestDb;

beforeAll(async () => {
  db = await startTestDb();
}, 120_000);

afterAll(async () => {
  await db?.stop();
});

/** An owner made through the API, as a pilot owner would be. */
async function ownerWithBusiness(phone: string) {
  const userId = await db.signUp(phone);
  const businessId = randomUUID();
  const created = await db.app().request("/v1/businesses", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${(await db.tokenFor(userId)).bearer}`,
    },
    body: JSON.stringify({
      id: businessId,
      name: `Locks ${phone}`,
      timeZone: "America/Chicago",
      tradePack: "locksmith",
    }),
  });
  expect(created.status).toBe(201);
  return { userId, businessId };
}

/** A technician of the business, added as an invite would. */
async function techOf(businessId: string, phone: string) {
  const userId = await db.signUp(phone);
  await db.admin`
    insert into identity.users (id, phone, name) values (${userId}, ${phone}, 'Tech')
    on conflict (id) do nothing`;
  await db.admin`
    insert into identity.memberships (business_id, user_id, role_id, active)
    select ${businessId}, ${userId}, id, true from identity.roles
     where business_id = ${businessId} and key = 'technician'`;
  return userId;
}

const search = async (userId: string, body: unknown) => {
  const { bearer } = await db.tokenFor(userId);
  return db.app().request("/v1/jobs/search", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${bearer}` },
    body: JSON.stringify(body),
  });
};

/** Customer and jobs inserted as the database owner; `held` jobs belong to the tech. */
async function seedJob(
  businessId: string,
  fields: { id?: string; phone: string; name: string; address: string; techId?: string },
) {
  const id = fields.id ?? randomUUID();
  const [customer] = await db.admin<{ id: string }[]>`
    insert into customers.customers (business_id, phone, name, last_address, job_count)
    values (${businessId}, ${fields.phone}, ${fields.name}, ${fields.address}, 1)
    on conflict (business_id, phone) where deleted_at is null and not passed do update set name = excluded.name
    returning id`;
  const [type] = await db.admin<{ id: string }[]>`
    select id from jobs.job_types where business_id = ${businessId} limit 1`;
  const [owner] = await db.admin<{ user_id: string }[]>`
    select m.user_id from identity.memberships m join identity.roles r on r.id = m.role_id
     where m.business_id = ${businessId} and r.key = 'owner' limit 1`;
  await db.admin`
    insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by,
                           scheduled_at, status, tech_id)
    values (${id}, ${businessId}, ${customer?.id ?? null}, ${type?.id ?? null}, ${fields.address},
            ${owner?.user_id ?? null}, now(), ${fields.techId ? "accepted" : "new"},
            ${fields.techId ?? null})`;
  return id;
}

describe("POST /v1/jobs/search against the real database", () => {
  it("given a tech and an owner of business A, when they search, then the tech gets only jobs they hold and neither gets a job or a total of business B", async () => {
    const a = await ownerWithBusiness("+15125551001");
    const b = await ownerWithBusiness("+15125551002");
    const tech = await techOf(a.businessId, "+15125551003");
    const other = await techOf(a.businessId, "+15125551004");
    const held = await seedJob(a.businessId, {
      phone: "+15125559001",
      name: "Hannah Held",
      address: "1 Held St",
      techId: tech,
    });
    await seedJob(a.businessId, {
      phone: "+15125559002",
      name: "Olga Other",
      address: "2 Other St",
      techId: other,
    });
    await seedJob(a.businessId, { phone: "+15125559003", name: "Nora New", address: "3 New St" });
    await seedJob(b.businessId, {
      phone: "+15125559001",
      name: "Hannah Held",
      address: "1 Held St",
    });

    const asTech = await search(tech, {});
    const asOwner = await search(a.userId, { q: "held" });
    const asOwnerAll = await search(a.userId, {});

    expect(asTech.status).toBe(200);
    expect(((await asTech.json()) as JobSearchPage).items.map((i) => i.id)).toEqual([held]);
    const ownerHeld = (await asOwner.json()) as JobSearchPage;
    expect(ownerHeld.items.map((i) => i.id)).toEqual([held]);
    expect(ownerHeld.totals.map((t) => t.businessId)).toEqual([a.businessId]);
    const ownerAll = (await asOwnerAll.json()) as JobSearchPage;
    expect(ownerAll.items).toHaveLength(3);
    expect(ownerAll.totals).toEqual([
      { businessId: a.businessId, jobs: 3, amountCents: 0, taxCents: 0, unpaidCents: 0 },
    ]);
  });

  it("given a user of business A, when they search with businessId of business B, then 404 not_found and nothing of B shows", async () => {
    const a = await ownerWithBusiness("+15125551011");
    const b = await ownerWithBusiness("+15125551012");
    await seedJob(b.businessId, { phone: "+15125559011", name: "Bea Hidden", address: "4 Hid St" });

    const own = await search(a.userId, { businessId: a.businessId });
    const response = await search(a.userId, { businessId: b.businessId });

    expect(own.status).toBe(200);
    const text = await response.text();
    expect(response.status).toBe(404);
    expect((JSON.parse(text) as ApiError).error.code).toBe("not_found");
    expect(text).not.toContain("Bea Hidden");
  });

  it("Given 10,000 jobs, then the speed test of the job search stays under 1 second, also with `customerId` (4 phone digits, part of a street, part of a name, tech + cash + this month, one customer)", async () => {
    const owner = await ownerWithBusiness("+15125552001");
    const tech = await techOf(owner.businessId, "+15125552002");
    const [type] = await db.admin<{ id: string }[]>`
      select id from jobs.job_types where business_id = ${owner.businessId} limit 1`;
    // 5,000 customers and 10,000 jobs spread over 400 days; every 3rd job is a done cash job.
    // Triggers off for the bulk load only (replica role), as the database owner.
    await db.admin.begin(async (tx) => {
      await tx.unsafe("set local session_replication_role = replica");
      await tx`
        insert into customers.customers (id, business_id, phone, name, last_address, job_count)
        select gen_random_uuid(), ${owner.businessId}, '+1512' || lpad((5550000 + n)::text, 7, '0'),
               'Customer ' || n || ' ' || (array['Lopez', 'Ray', 'Hill', 'Stone'])[1 + n % 4],
               n || ' Main St', 2
          from generate_series(1, 5000) n`;
      await tx`
        insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by,
                               created_at, scheduled_at, status, tech_id, amount_cents,
                               payment_method, paid_to, tech_percent, tech_share_cents,
                               business_share_cents, closed_at, closed_by, notes, number,
                               duration_minutes)
        select gen_random_uuid(), ${owner.businessId}, c.id, ${type?.id ?? null},
               c.last_address || ' Apt ' || n, ${owner.userId}::uuid,
               now() - make_interval(days => n % 400), now() - make_interval(days => n % 400),
               case when n % 3 = 0 then 'done' else 'new' end,
               case when n % 3 = 0 then ${tech}::uuid else null end,
               case when n % 3 = 0 then 10000 end,
               case when n % 3 = 0 then 'cash' end,
               case when n % 3 = 0 then 'tech' end,
               case when n % 3 = 0 then 40 end,
               case when n % 3 = 0 then 4000 end,
               case when n % 3 = 0 then 6000 end,
               case when n % 3 = 0 then now() - make_interval(days => n % 400) end,
               case when n % 3 = 0 then ${tech}::uuid end,
               case when n % 5 = 0 then 'gate code ' || n end,
               -- The numbering and length triggers are off here too, so both come with the row.
               100000 + n, 60
          from generate_series(1, 10000) n
          join (select row_number() over () as k, id, last_address from customers.customers
                 where business_id = ${owner.businessId}) c on c.k = 1 + n % 5000`;
    });
    await db.admin`analyze jobs.jobs`;
    await db.admin`analyze customers.customers`;
    const monthStart = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1));
    // Customer k has jobs k - 1 and k + 4999, so this one has job 5 and its notes.
    const [noted] = await db.admin<{ customer_id: string }[]>`
      select customer_id from jobs.jobs
       where business_id = ${owner.businessId} and notes = 'gate code 5'`;
    const searches = [
      { customerId: noted?.customer_id as string },
      { q: "5550" },
      { q: "Main St Apt 17" },
      { q: "lopez" },
      {
        techIds: [tech],
        paymentMethods: ["cash"],
        from: monthStart.toISOString(),
        to: new Date(Date.now() + 86_400_000).toISOString(),
      },
    ];

    for (const body of searches) {
      const started = performance.now();
      const response = await search(owner.userId, { businessId: owner.businessId, ...body });
      const took = performance.now() - started;

      expect(response.status).toBe(200);
      const page = (await response.json()) as JobSearchPage;
      expect(page.totals[0]?.jobs).toBeGreaterThan(0);
      expect(took).toBeLessThan(1000);
      if ("customerId" in body) {
        expect((page.items as JobSearchRow[]).map((i) => i.notes)).toContain("gate code 5");
      }
    }
  }, 120_000);
});

const ZONE = "America/Chicago";
const MARCH = monthBounds("2026-03", ZONE);
const NOT_MISTAKES = cancelKinds.filter((kind) => kind !== "made_by_mistake");

let phones = 0;
const newPhone = () => `+1555${String(4_970_000 + ++phones)}`;

interface Shop {
  businessId: string;
  owner: string;
}

const post = async (userId: string, path: string, body: unknown, app = db.app()) =>
  app.request(path, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${(await db.tokenFor(userId)).bearer}`,
    },
    body: JSON.stringify(body),
  });

const newShop = async (): Promise<Shop> => {
  const { userId, businessId } = await ownerWithBusiness(newPhone());
  return { businessId, owner: userId };
};

const newTech = (shop: Shop) => techOf(shop.businessId, newPhone());

interface Seed {
  status?: "new" | "done" | "canceled";
  /** The cancel time of a canceled job, the close time of a done one. */
  at?: string;
  reason?: string | null;
  tech?: string;
  /** A done job's tax: 800 is 8% of its $100. */
  rate?: number;
}

let jobNumber = 4000;

/** One job written as it stands, triggers off. Canceled on March 10 when nothing is said. */
async function addJob(shop: Shop, seed: Seed = {}): Promise<string> {
  const { status = "canceled", at = "2026-03-10T18:00:00.000Z", reason = null, tech, rate } = seed;
  const id = randomUUID();
  const closing = {
    new: {},
    canceled: { closed_at: at, cancel_reason: reason },
    done: {
      closed_at: at,
      amount_cents: 10_000,
      payment_method: "cash",
      paid_to: "business",
      tech_percent: 0,
      tech_share_cents: 0,
      business_share_cents: 10_000,
      ...(rate !== undefined && { tax_basis_points: rate, tax_cents: rate }),
    },
  }[status];
  await db.admin.begin(async (tx) => {
    await tx.unsafe("set local session_replication_role = replica");
    const [customer] = await tx<{ id: string }[]>`
      insert into customers.customers (business_id, phone, name, job_count)
      values (${shop.businessId}, '+15558880000', 'Carla Reed', 1)
      on conflict (business_id, phone) where deleted_at is null and not passed do update set name = excluded.name
      returning id`;
    const [type] = await tx<{ id: string }[]>`
      select id from jobs.job_types where business_id = ${shop.businessId} order by id limit 1`;
    const row = {
      id,
      business_id: shop.businessId,
      customer_id: customer?.id,
      job_type_id: type?.id,
      address: "1 Main St",
      created_by: shop.owner,
      created_at: "2026-01-01T00:00:00.000Z",
      scheduled_at: "2026-01-02T00:00:00.000Z",
      status,
      status_changed_at: at,
      tech_id: tech ?? null,
      number: ++jobNumber,
      duration_minutes: 60,
      ...closing,
    };
    await tx`insert into jobs.jobs ${tx(row as Record<string, unknown>)}`;
  });
  return id;
}

interface ListPage {
  items: { id: string }[];
  totals: unknown;
}

/** Both job lists (`searchJobs` and `searchJobsTable`): their rows and totals. */
async function bothLists(shop: Shop, filters: object, userId = shop.owner) {
  const read = async (path: string) => {
    const response = await post(userId, path, { businessId: shop.businessId, ...filters });
    expect(response.status).toBe(200);
    return (await response.json()) as ListPage;
  };
  const found = await read("/v1/jobs/search");
  const table = await read("/v1/jobs-table/search");
  return {
    search: found.items.map((job) => job.id).sort(),
    table: table.items.map((job) => job.id).sort(),
    searchTotals: found.totals,
    tableTotals: table.totals,
  };
}

/** Both lists hold exactly these jobs, in the rows and the totals. */
async function expectBoth(shop: Shop, filters: object, jobs: string[], userId = shop.owner) {
  const lists = await bothLists(shop, filters, userId);
  const wanted = [...jobs].sort();
  expect(lists.search).toEqual(wanted);
  expect(lists.table).toEqual(wanted);
  expect(lists.searchTotals).toEqual(
    wanted.length
      ? [
          {
            businessId: shop.businessId,
            jobs: wanted.length,
            amountCents: 0,
            taxCents: 0,
            unpaidCents: 0,
          },
        ]
      : [],
  );
  expect(lists.tableTotals).toMatchObject({ jobs: wanted.length });
}

describe("Jobs list: cancel reason filter", () => {
  it("Given canceled jobs of every reason, when the list asks for every kind but `made_by_mistake`, then only the job made by mistake is left out, in the rows and the totals", async () => {
    const shop = await newShop();
    const reasons = [
      "Customer canceled",
      "Customer found someone else",
      "Customer wasn't there",
      "Price too high",
      "Moved away",
    ];
    const kept: string[] = [];
    for (const reason of reasons) kept.push(await addJob(shop, { reason }));
    await addJob(shop, { reason: "Made by mistake" });

    await expectBoth(shop, { cancelKinds: NOT_MISTAKES }, kept);
  });

  it('Given a reason saved with a note ("Price too high: ..."), when the list asks for `price_too_high`, then the job is in it', async () => {
    const shop = await newShop();
    const noted = await addJob(shop, { reason: "Price too high: wanted half" });
    await addJob(shop, { reason: "Customer canceled: price too high" });

    await expectBoth(shop, { cancelKinds: ["price_too_high"] }, [noted]);
  });

  it("Given a typed reason and an erased one, when the list asks for `other`, then both are in it", async () => {
    const shop = await newShop();
    const typed = await addJob(shop, { reason: "Moved away" });
    const erased = await addJob(shop, { reason: null });
    await addJob(shop, { reason: "Price too high" });

    await expectBoth(shop, { cancelKinds: ["other"] }, [typed, erased]);
  });

  it("Given open and done jobs, when the list asks for any `cancelKinds`, `canceledFrom` or `canceledTo`, then they are not in it", async () => {
    const shop = await newShop();
    const canceled = await addJob(shop);
    await addJob(shop, { status: "new" });
    await addJob(shop, { status: "done" });

    await expectBoth(shop, { cancelKinds: [...cancelKinds] }, [canceled]);
    await expectBoth(shop, { canceledFrom: MARCH.from }, [canceled]);
    await expectBoth(shop, { canceledTo: MARCH.to }, [canceled]);
  });

  it("Given jobs canceled just before, at the start, inside and at the end of the range, when the list asks for it, then only the start and inside ones match", async () => {
    const shop = await newShop();
    const before = new Date(Date.parse(MARCH.from) - 1).toISOString();
    await addJob(shop, { at: before });
    const atStart = await addJob(shop, { at: MARCH.from });
    const inside = await addJob(shop, { at: "2026-03-10T18:00:00.000Z" });
    await addJob(shop, { at: MARCH.to });

    await expectBoth(shop, { canceledFrom: MARCH.from, canceledTo: MARCH.to }, [atStart, inside]);
  });

  it("Given a cancel reason and a tech filter, when both are sent, then only jobs matching both are listed", async () => {
    const shop = await newShop();
    const mike = await newTech(shop);
    const dani = await newTech(shop);
    const both = await addJob(shop, { reason: "Price too high", tech: mike });
    await addJob(shop, { reason: "Price too high", tech: dani });
    await addJob(shop, { reason: "Customer canceled", tech: mike });

    await expectBoth(shop, { cancelKinds: ["price_too_high"], techIds: [mike] }, [both]);
  });

  it("Given a month with a mistake in it, when the list asks for the other kinds and that month, then its job count equals `gotAway.jobs` of `getOwnerInsights`", async () => {
    const shop = await newShop();
    const first = await addJob(shop, { reason: "Price too high", at: MARCH.from });
    const second = await addJob(shop, { reason: null });
    await addJob(shop, { reason: "Made by mistake" });
    await addJob(shop, { reason: "Price too high", at: MARCH.to });
    const { bearer } = await db.tokenFor(shop.owner);

    const response = await db
      .app()
      .request(`/v1/insights/owner?businessId=${shop.businessId}&month=2026-03`, {
        headers: { authorization: `Bearer ${bearer}` },
      });

    expect(response.status).toBe(200);
    const { gotAway } = (await response.json()) as OwnerInsights;
    expect(gotAway.jobs).toBe(2);
    const month = { canceledFrom: MARCH.from, canceledTo: MARCH.to };
    await expectBoth(shop, { cancelKinds: NOT_MISTAKES, ...month }, [first, second]);
  });

  it("Given none of the three fields, when the list is asked, then it answers as before", async () => {
    const shop = await newShop();
    const all = [
      await addJob(shop, { reason: "Made by mistake" }),
      await addJob(shop, { status: "new" }),
      await addJob(shop, { status: "done" }),
    ];

    const lists = await bothLists(shop, {});

    expect(lists.search).toEqual([...all].sort());
    expect(lists.table).toEqual([...all].sort());
  });

  it("Given `cancelKinds` in an export, when the file is built, then it holds exactly the jobs the list shows", async () => {
    const shop = await newShop();
    const match = await addJob(shop, { reason: "Price too high" });
    await addJob(shop, { reason: "Customer canceled" });
    await addJob(shop, { status: "done" });
    const filters = { businessId: shop.businessId, cancelKinds: ["price_too_high"] };
    const spreadsheet = createFakeSpreadsheetWriter();

    const response = await post(shop.owner, "/v1/exports/jobs", filters, db.app({ spreadsheet }));

    expect(response.status).toBe(200);
    const listed = await post(shop.owner, "/v1/jobs/search", filters);
    const { items } = (await listed.json()) as ListPage;
    expect(items.map((job) => job.id)).toEqual([match]);
    const jobs = spreadsheet.built.at(-1)?.sheets.find((sheet) => sheet.name === "Jobs");
    expect(jobs?.rows).toHaveLength(items.length);
  });

  it("Given a tech, when they filter by cancel reason, then they get only their own jobs", async () => {
    const shop = await newShop();
    const mike = await newTech(shop);
    const dani = await newTech(shop);
    const at = new Date(Date.now() - 3_600_000).toISOString();
    const own = await addJob(shop, { reason: "Price too high", tech: mike, at });
    await addJob(shop, { reason: "Customer canceled", tech: mike, at });
    await addJob(shop, { reason: "Price too high", tech: dani, at });
    await addJob(shop, { reason: "Price too high", at });

    const response = await post(mike, "/v1/jobs/search", {
      businessId: shop.businessId,
      cancelKinds: ["price_too_high"],
    });

    expect(response.status).toBe(200);
    const { items } = (await response.json()) as ListPage;
    expect(items.map((job) => job.id)).toEqual([own]);
  });

  it("Given a caller from business B, when they filter business A by cancel reason, then they get 404 and no job of A", async () => {
    const a = await newShop();
    const b = await newShop();
    const job = await addJob(a, { reason: "Price too high" });
    const body = { businessId: a.businessId, cancelKinds: ["price_too_high"] };

    const found = await post(b.owner, "/v1/jobs/search", body);
    const table = await post(b.owner, "/v1/jobs-table/search", body);

    for (const response of [found, table]) {
      expect(response.status).toBe(404);
      expect(await response.text()).not.toContain(job);
    }
  });
});

// Spec: agent-os/specs/2026-12-24-0910-customers-last-served (B580). The quote and notes of a row.
// Which jobs have a quote is in supabase/tests/job_search.sql.
describe("POST /v1/jobs/search quote and notes", () => {
  const rows = async (userId: string, body: unknown) => {
    const response = await search(userId, body);
    expect(response.status).toBe(200);
    return ((await response.json()) as { items: JobSearchRow[] }).items;
  };
  const quoteAndNotes = (row: JobSearchRow) => ({
    quotedPriceCents: row.quotedPriceCents,
    notes: row.notes,
  });
  /** An open job quoted $130 with notes. */
  const quotedJob = async (businessId: string, phone: string, techId?: string) => {
    const id = await seedJob(businessId, {
      phone,
      name: "Maria Lopez",
      address: "2100 Ross Ave",
      ...(techId && { techId }),
    });
    await db.admin`
      update jobs.jobs set quoted_price_cents = 13000, notes = 'Gate code 4411' where id = ${id}`;
    const [job] = await db.admin<{ customer_id: string }[]>`
      select customer_id from jobs.jobs where id = ${id}`;
    return { id, customerId: job?.customer_id as string };
  };

  it("Given a job with notes, when the owner asks with its `customerId`, then `notes` has them; given no `customerId`, then `notes` is null", async () => {
    const shop = await newShop();
    const job = await quotedJob(shop.businessId, newPhone());

    const ofCustomer = await rows(shop.owner, {
      businessId: shop.businessId,
      customerId: job.customerId,
    });
    const all = await rows(shop.owner, { businessId: shop.businessId });

    expect(ofCustomer.map((row) => row.notes)).toEqual(["Gate code 4411"]);
    expect(all.map((row) => row.notes)).toEqual([null]);
  });

  it("Given an erased customer, when the owner asks for their jobs, then `notes` is null", async () => {
    const shop = await newShop();
    const job = await quotedJob(shop.businessId, newPhone());
    await db.admin`
      update jobs.jobs set status = 'canceled', closed_at = now(), closed_by = ${shop.owner},
             cancel_reason = 'Customer canceled' where id = ${job.id}`;
    const erased = await post(shop.owner, `/v1/customers/${job.customerId}/erase`, {
      businessId: shop.businessId,
    });
    expect(erased.status).toBe(200);

    const found = await rows(shop.owner, {
      businessId: shop.businessId,
      customerId: job.customerId,
    });

    expect(found.map((row) => row.notes)).toEqual([null]);
  });

  it("Given a tech, when they list their own jobs, with or without `customerId`, then `quotedPriceCents` and `notes` are null on every row, also on their open job with both", async () => {
    const shop = await newShop();
    const mike = await newTech(shop);
    const job = await quotedJob(shop.businessId, newPhone(), mike);

    const all = await rows(mike, { businessId: shop.businessId });
    const ofCustomer = await rows(mike, {
      businessId: shop.businessId,
      customerId: job.customerId,
    });

    const nothing = [{ quotedPriceCents: null, notes: null }];
    expect(all.map(quoteAndNotes)).toEqual(nothing);
    expect(ofCustomer.map(quoteAndNotes)).toEqual(nothing);
  });

  it("Given the owner of A who is a tech in B, when they list across both, then the quote shows only on jobs of A, and the customers by last job are only A's", async () => {
    const a = await newShop();
    const b = await newShop();
    await db.admin`
      insert into identity.memberships (business_id, user_id, role_id, active)
      select ${b.businessId}, ${a.owner}, id, true from identity.roles
       where business_id = ${b.businessId} and key = 'technician'`;
    // A's first saved customer has the later job, so last job and saved order differ.
    const later = await quotedJob(a.businessId, newPhone());
    const earlier = await quotedJob(a.businessId, newPhone());
    const inB = await quotedJob(b.businessId, newPhone(), a.owner);
    await db.admin`
      update jobs.jobs set scheduled_at = now() - interval '7 days' where id = ${earlier.id}`;

    const jobs = await rows(a.owner, {});
    const response = await post(a.owner, "/v1/customers/search", { order: "last_job" });

    const quotes = Object.fromEntries(jobs.map((row) => [row.id, row.quotedPriceCents]));
    expect(quotes).toEqual({ [later.id]: 13000, [earlier.id]: 13000, [inB.id]: null });
    expect(response.status).toBe(200);
    const customers = (await response.json()) as { items: { id: string }[] };
    expect(customers.items.map((c) => c.id)).toEqual([later.customerId, earlier.customerId]);
  });
});

// Spec: agent-os/specs/2026-12-26-0900-tax-on-top/b721.md (B721).
describe("POST /v1/jobs/search: tax", () => {
  const read = async (userId: string, body: object) => {
    const response = await search(userId, body);
    expect(response.status).toBe(200);
    return (await response.json()) as JobSearchPage;
  };
  const taxes = (page: JobSearchPage) =>
    Object.fromEntries(page.items.map((item) => [item.id, item.taxCents]));

  it("R1. Given a done job with tax, when the jobs are searched, then its row has the tax and the totals have amount and tax apart; R2. a done job without one says 0, a canceled one null", async () => {
    const shop = await newShop();
    const taxed = await addJob(shop, { status: "done", rate: 800 });
    const plain = await addJob(shop, { status: "done" });
    const canceled = await addJob(shop);

    const page = await read(shop.owner, { businessId: shop.businessId });

    expect(taxes(page)).toEqual({ [taxed]: 800, [plain]: 0, [canceled]: null });
    expect(page.items.find((item) => item.id === taxed)?.amountCents).toBe(10_000);
    expect(page.totals).toEqual([
      { businessId: shop.businessId, jobs: 3, amountCents: 20_000, taxCents: 800, unpaidCents: 0 },
    ]);
  });

  it("R4. Given a min or max amount filter, then it compares the price before tax", async () => {
    const shop = await newShop();
    const taxed = await addJob(shop, { status: "done", rate: 800 });
    const { businessId } = shop;

    const price = await read(shop.owner, {
      businessId,
      minAmountCents: 10_000,
      maxAmountCents: 10_000,
    });
    const paid = await read(shop.owner, {
      businessId,
      minAmountCents: 10_800,
      maxAmountCents: 10_800,
    });

    expect(taxes(price)).toEqual({ [taxed]: 800 });
    expect(paid.items).toEqual([]);
  });

  it("R25. Given a tech, then they see tax only on their own jobs; business A never sees B's", async () => {
    const [a, b] = [await newShop(), await newShop()];
    const tech = await newTech(a);
    const own = await addJob(a, { status: "done", rate: 800, tech });
    const other = await addJob(a, { status: "done", rate: 1000 });
    await addJob(b, { status: "done", rate: 500 });

    const [asTech, asOwner] = [await read(tech, {}), await read(a.owner, {})];

    expect(taxes(asTech)).toEqual({ [own]: 800 });
    expect(asTech.totals.map((line) => line.taxCents)).toEqual([800]);
    expect(taxes(asOwner)).toEqual({ [own]: 800, [other]: 1000 });
    expect(asOwner.totals.map((line) => line.taxCents)).toEqual([1800]);
  });
});
