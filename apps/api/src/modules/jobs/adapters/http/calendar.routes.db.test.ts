// Spec: agent-os/specs/2026-12-23-0651-calendar-customers (B502). The calendar's customer name, late
// and canceled jobs on a real database, through the route, next to the answers they must match:
// the board and the Jobs table. The exact minutes are in supabase/tests/calendar_customer_fields.sql.
import { randomUUID } from "node:crypto";
import type { ApiError, Board, Calendar, JobStatus, JobsTablePage } from "@jovi/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startTestDb, type TestDb } from "../../../../platform/testing";

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

let db: TestDb;

beforeAll(async () => {
  db = await startTestDb();
}, 120_000);

afterAll(async () => {
  await db?.stop();
});

interface Shop {
  businessId: string;
  owner: string;
}

let phones = 0;
const newPhone = () => `+1555${String(5_020_000 + ++phones)}`;

const call = async (userId: string, path: string, body?: unknown) =>
  db.app().request(path, {
    method: body ? "POST" : "GET",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${(await db.tokenFor(userId)).bearer}`,
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });

async function newShop(): Promise<Shop> {
  const owner = await db.signUp(newPhone());
  const businessId = randomUUID();
  const created = await call(owner, "/v1/businesses", {
    id: businessId,
    name: "Key Pro",
    timeZone: "America/Chicago",
    tradePack: "locksmith",
  });
  expect(created.status).toBe(201);
  return { businessId, owner };
}

/** Puts a person in the business under one of its roles. */
const join = (shop: Shop, userId: string, role: string) => db.admin`
  insert into identity.memberships (business_id, user_id, role_id)
  select ${shop.businessId}, ${userId}, id from identity.roles
   where business_id = ${shop.businessId} and key = ${role}`;

async function newTech(shop: Shop, name: string) {
  const phone = newPhone();
  const id = await db.signUp(phone);
  await db.admin`update identity.users set name = ${name} where id = ${id}`;
  await join(shop, id, "technician");
  return { id, phone };
}

/** A member whose role holds only these actions. */
async function memberWith(shop: Shop, keys: string[]) {
  const id = await db.signUp(newPhone());
  await db.admin`
    insert into identity.roles (business_id, key, name) values (${shop.businessId}, 'office', 'Office')`;
  await db.admin`
    insert into identity.role_permissions (business_id, role_id, permission_key)
    select ${shop.businessId}, r.id, k from identity.roles r, unnest(${keys}::text[]) k
     where r.business_id = ${shop.businessId} and r.key = 'office'`;
  await join(shop, id, "office");
  return id;
}

let jobNumber = 5020;

/** One job of James Carter that started `minutesAgo`, written as it stands (triggers off). */
async function addJob(shop: Shop, status: JobStatus, minutesAgo: number, tech?: string) {
  const id = randomUUID();
  await db.admin.begin(async (tx) => {
    await tx.unsafe("set local session_replication_role = replica");
    await tx`
      with customer as (
        insert into customers.customers (business_id, phone, name, job_count)
        values (${shop.businessId}, '+15558880502', 'James Carter', 1)
        on conflict (business_id, phone) where deleted_at is null and not passed do update set name = excluded.name
        returning id)
      insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by,
                             scheduled_at, status, tech_id, number, duration_minutes, closed_at)
      select ${id}, ${shop.businessId}, customer.id,
             (select id from jobs.job_types where business_id = ${shop.businessId} limit 1), '1 Main St',
             ${shop.owner}, now() - make_interval(mins => ${minutesAgo}), ${status}, ${tech ?? null},
             ${++jobNumber}, 60, case when ${status} = 'canceled' then now() end
        from customer`;
  });
  return id;
}

/** Four days from the day before yesterday (UTC): the last hours are in it in any zone. */
const calendarPath = (shop: Shop, more = "") => {
  const from = new Date(Date.now() - 2 * DAY).toISOString().slice(0, 10);
  return `/v1/calendar?businessId=${shop.businessId}&from=${from}&days=4${more}`;
};

async function readCalendar(shop: Shop, userId = shop.owner, more = "") {
  const response = await call(userId, calendarPath(shop, more));
  expect(response.status, await response.clone().text()).toBe(200);
  return ((await response.json()) as Calendar).jobs;
}

async function readBoard(shop: Shop, userId = shop.owner) {
  const response = await call(userId, `/v1/board?businessId=${shop.businessId}`);
  expect(response.status).toBe(200);
  return (await response.json()) as Board;
}

const byId = (a: { id: string }, b: { id: string }) => a.id.localeCompare(b.id);

/** What the board says of each late job, in the calendar's words. */
const lateOnBoard = (board: Board) =>
  board.needsYou
    .flatMap((item) =>
      item.reason === "late"
        ? [
            {
              id: item.job.id,
              customerName: item.job.customerName,
              lateSince: item.lateSince,
              techPhone: item.techPhone,
            },
          ]
        : [],
    )
    .sort(byId);
const lateInCalendar = (jobs: Calendar["jobs"]) =>
  jobs
    .filter((job) => job.lateSince !== null)
    .map(({ id, customerName, lateSince, techPhone }) => ({
      id,
      customerName,
      lateSince,
      techPhone,
    }))
    .sort(byId);

const errorCode = (text: string) => (JSON.parse(text) as ApiError).error.code;

describe("GET /v1/calendar customer and late against the real database (B502)", () => {
  it("Given a late job, when the calendar is read, then `lateSince`, `techPhone` and the customer's name match the board", async () => {
    const shop = await newShop();
    const mike = await newTech(shop, "Mike");
    const late = await addJob(shop, "accepted", 41, mike.id);
    const onTime = await addJob(shop, "accepted", 5, mike.id);

    const jobs = await readCalendar(shop);

    const board = lateOnBoard(await readBoard(shop));
    expect(board).toEqual([
      expect.objectContaining({ id: late, customerName: "James Carter", techPhone: mike.phone }),
    ]);
    expect(lateInCalendar(jobs)).toEqual(board);
    expect(jobs.find((job) => job.id === onTime)).toMatchObject({
      lateSince: null,
      customerName: "James Carter",
    });
  });

  it("Given jobs in every open status, when both are read, then `lateSince`, `techPhone` and the name match the Jobs table", async () => {
    const shop = await newShop();
    const mike = await newTech(shop, "Mike");
    await addJob(shop, "new", 30);
    await addJob(shop, "accepted", 20, mike.id);
    await addJob(shop, "on_the_way", 10, mike.id);
    await addJob(shop, "arrived", 50, mike.id);
    await addJob(shop, "canceled", 25, mike.id);

    const jobs = await readCalendar(shop, shop.owner, "&includeCanceled=true");

    const table = await call(shop.owner, "/v1/jobs-table/search", { businessId: shop.businessId });
    const { items } = (await table.json()) as JobsTablePage;
    const facts = (job: Pick<JobsTablePage["items"][number], (typeof keys)[number]>) =>
      Object.fromEntries(keys.map((key) => [key, job[key]]));
    const keys = ["id", "status", "customerName", "lateSince", "techPhone"] as const;
    expect(items).toHaveLength(5);
    expect([...jobs].sort(byId).map(facts)).toEqual([...items].sort(byId).map(facts));
  });

  it("Given a caller without `customer.view`, when they read the calendar, then the name is null, as on the board", async () => {
    const shop = await newShop();
    const mike = await newTech(shop, "Mike");
    const helper = await memberWith(shop, ["job.view_all", "team.manage"]);
    const late = await addJob(shop, "accepted", 41, mike.id);

    const response = await call(helper, calendarPath(shop));

    const text = await response.text();
    expect(response.status).toBe(200);
    expect(text).not.toContain("James Carter");
    const { jobs } = JSON.parse(text) as Calendar;
    expect(jobs).toEqual([
      expect.objectContaining({ id: late, customerName: null, techPhone: mike.phone }),
    ]);
    expect(lateInCalendar(jobs)).toEqual(lateOnBoard(await readBoard(shop, helper)));
  });

  it("Given a caller without `team.manage`, when they read a late job, then `techPhone` is null and `lateSince` is not", async () => {
    const shop = await newShop();
    const mike = await newTech(shop, "Mike");
    const helper = await memberWith(shop, ["job.view_all", "customer.view"]);
    await addJob(shop, "accepted", 41, mike.id);

    const response = await call(helper, calendarPath(shop));

    const text = await response.text();
    expect(response.status).toBe(200);
    expect(text).not.toContain(mike.phone);
    const { jobs } = JSON.parse(text) as Calendar;
    expect(jobs).toEqual([
      expect.objectContaining({
        customerName: "James Carter",
        lateSince: expect.any(String),
        techPhone: null,
      }),
    ]);
    expect(lateInCalendar(jobs)).toEqual(lateOnBoard(await readBoard(shop, helper)));
  });
});

describe("GET /v1/calendar canceled jobs against the real database (B502)", () => {
  it("Given a canceled job, when the calendar is read without `includeCanceled`, then it is left out; with it, it is there", async () => {
    const shop = await newShop();
    const mike = await newTech(shop, "Mike");
    const open = await addJob(shop, "accepted", 5, mike.id);
    const canceled = await addJob(shop, "canceled", 41, mike.id);

    const without = await readCalendar(shop);
    const withFalse = await readCalendar(shop, shop.owner, "&includeCanceled=false");
    const withCanceled = await readCalendar(shop, shop.owner, "&includeCanceled=true");

    expect(without.map((job) => job.id)).toEqual([open]);
    expect(withFalse.map((job) => job.id)).toEqual([open]);
    expect(withCanceled.map((job) => job.id).sort()).toEqual([open, canceled].sort());
    expect(withCanceled.find((job) => job.id === canceled)).toMatchObject({
      status: "canceled",
      lateSince: null,
      techPhone: null,
    });
  });
});

describe("GET /v1/calendar across businesses against the real database (B502)", () => {
  it("Given the owner and a tech of another business, when they read this business's calendar, then they are refused with no name or phone, and their own has none of its jobs", async () => {
    const [shop, other] = [await newShop(), await newShop()];
    const mike = await newTech(shop, "Mike");
    const bea = await newTech(other, "Bea");
    await addJob(shop, "accepted", 41, mike.id);
    const theirs = await addJob(other, "accepted", 41, bea.id);

    const byOwner = await call(other.owner, calendarPath(shop, "&includeCanceled=true"));
    const byTech = await call(bea.id, calendarPath(shop, "&includeCanceled=true"));
    const own = await readCalendar(other);

    // The tech holds job.view_all nowhere, so the gate refuses before the business is looked at.
    expect([byOwner.status, byTech.status]).toEqual([404, 403]);
    const texts = [await byOwner.text(), await byTech.text()];
    expect(texts.map(errorCode)).toEqual(["not_found", "permission_denied"]);
    expect(texts.join()).not.toMatch(/James Carter|\+1555/);
    expect(own).toEqual([
      expect.objectContaining({
        id: theirs,
        customerName: "James Carter",
        techPhone: bea.phone,
      }),
    ]);
  });

  it("Given a person who owns one business and only sees jobs in another, when they read the other's calendar, then their own rights open no name or phone there", async () => {
    const [shop, own] = [await newShop(), await newShop()];
    const mike = await newTech(shop, "Mike");
    await memberWith(shop, ["job.view_all"]);
    await join(shop, own.owner, "office");
    await addJob(shop, "accepted", 41, mike.id);

    const jobs = await readCalendar(shop, own.owner);

    expect(jobs).toEqual([
      expect.objectContaining({
        customerName: null,
        lateSince: expect.any(String),
        techPhone: null,
      }),
    ]);
  });
});

// Spec: agent-os/specs/2026-12-23-1432-job-text-and-address-rules (B531). An address shows by the Jobs table's
// rule: with customer.view, or on the caller's own open job. Hidden is "" here and null there.
describe("GET /v1/calendar address against the real database (B531)", () => {
  const ADDRESS = "1 Main St";
  /** Sees every job and works jobs, but sees no customer. */
  const HELPER = ["job.view_all", "job.accept", "job.update_status"];
  const ALL = "&includeCanceled=true";

  const addressOf = (jobs: Calendar["jobs"]) =>
    Object.fromEntries(jobs.map((job) => [job.id, job.address]));

  const readTable = async (shop: Shop, userId: string) => {
    const response = await call(userId, "/v1/jobs-table/search", { businessId: shop.businessId });
    expect(response.status, await response.clone().text()).toBe(200);
    return ((await response.json()) as JobsTablePage).items;
  };

  /** Closes a job as it stands (triggers off). */
  const markDone = (jobId: string) =>
    db.admin.begin(async (tx) => {
      await tx.unsafe("set local session_replication_role = replica");
      await tx`
        update jobs.jobs
           set status = 'done', closed_at = now(), amount_cents = 15000, payment_method = 'cash',
               paid_to = 'business', tech_percent = 0, tech_share_cents = 0,
               business_share_cents = 15000
         where id = ${jobId}`;
    });

  it("Given a caller with `customer.view`, when they read the calendar, then each job has its address", async () => {
    const shop = await newShop();
    const mike = await newTech(shop, "Mike");
    const viewer = await memberWith(shop, ["job.view_all", "customer.view"]);
    const open = await addJob(shop, "accepted", 41, mike.id);
    const canceled = await addJob(shop, "canceled", 25, mike.id);

    const jobs = await readCalendar(shop, viewer, ALL);

    expect(addressOf(jobs)).toEqual({ [open]: ADDRESS, [canceled]: ADDRESS });
  });

  it('Given a caller with `job.view_all` and no `customer.view`, when they read the calendar, then `address` is `""` on every job, the canceled ones too when asked for', async () => {
    const shop = await newShop();
    const mike = await newTech(shop, "Mike");
    const helper = await memberWith(shop, HELPER);
    const fresh = await addJob(shop, "new", 30);
    const open = await addJob(shop, "accepted", 41, mike.id);
    const canceled = await addJob(shop, "canceled", 25, mike.id);

    const jobs = await readCalendar(shop, helper);
    const withCanceled = await readCalendar(shop, helper, ALL);

    expect(addressOf(jobs)).toEqual({ [fresh]: "", [open]: "" });
    expect(addressOf(withCanceled)).toEqual({ [fresh]: "", [open]: "", [canceled]: "" });
  });

  it('Given that caller holds an open job, when they read the calendar, then that job has its address, and once it is done it is `""`', async () => {
    const shop = await newShop();
    const helper = await memberWith(shop, HELPER);
    const own = await addJob(shop, "arrived", 10, helper);

    const whileOpen = await readCalendar(shop, helper);
    await markDone(own);
    const onceDone = await readCalendar(shop, helper);

    expect(addressOf(whileOpen)).toEqual({ [own]: ADDRESS });
    expect(addressOf(onceDone)).toEqual({ [own]: "" });
  });

  it("Given the same jobs, when that caller reads the calendar and the Jobs table, then the same jobs show an address", async () => {
    const shop = await newShop();
    const mike = await newTech(shop, "Mike");
    const helper = await memberWith(shop, HELPER);
    const own = await addJob(shop, "on_the_way", 10, helper);
    await markDone(await addJob(shop, "arrived", 90, helper));
    await addJob(shop, "canceled", 25, helper);
    await addJob(shop, "accepted", 5, mike.id);
    await addJob(shop, "new", 30);

    const jobs = await readCalendar(shop, helper, ALL);
    const table = await readTable(shop, helper);

    const shown = (rows: { id: string; address: string | null }[]) =>
      rows.filter((row) => row.address).map((row) => row.id);
    expect([jobs.length, table.length]).toEqual([5, 5]);
    expect(shown(table)).toEqual([own]);
    expect(shown(jobs)).toEqual(shown(table));
  });

  it('Given a person with `customer.view` only in business B, when they read the calendar of A with `job.view_all` there, then addresses of A are `""`', async () => {
    const [a, b] = [await newShop(), await newShop()];
    const mike = await newTech(a, "Mike");
    await memberWith(a, ["job.view_all"]);
    await join(a, b.owner, "office");
    const theirs = await addJob(a, "accepted", 41, mike.id);
    const own = await addJob(b, "new", 30);

    const jobsOfA = await readCalendar(a, b.owner);
    const jobsOfB = await readCalendar(b);

    expect(addressOf(jobsOfA)).toEqual({ [theirs]: "" });
    expect(addressOf(jobsOfB)).toEqual({ [own]: ADDRESS });
  });

  it("Given a role with `job.view_all` and `job.add_own` but no `customer.view`, when they read the calendar and the Jobs table after adding a job for a known customer, then they get the address they typed, never the saved name, and an all-zero customer id in the table", async () => {
    const shop = await newShop();
    const helper = await memberWith(shop, ["job.view_all", "job.add_own"]);
    const known = await addJob(shop, "canceled", 25);
    const [type] = await db.admin<{ id: string }[]>`
      select id from jobs.job_types
       where business_id = ${shop.businessId} and fields = '[]'::jsonb limit 1`;
    const id = randomUUID();
    const added = await call(helper, "/v1/own-jobs", {
      id,
      businessId: shop.businessId,
      phone: "+15558880502",
      customerName: "Typed Tom",
      address: "7 Typed Rd",
      jobTypeId: type?.id,
      customFields: {},
    });
    expect(added.status, await added.clone().text()).toBe(201);

    const jobs = await readCalendar(shop, helper, ALL);
    const table = await readTable(shop, helper);

    const row = table.find((one) => one.id === id);
    expect(addressOf(jobs)).toEqual({ [id]: "7 Typed Rd", [known]: "" });
    expect(row).toMatchObject({
      address: "7 Typed Rd",
      customerId: "00000000-0000-0000-0000-000000000000",
    });
    expect(JSON.stringify([jobs, table])).not.toContain("James Carter");
  });

  it("Given a tech with no `job.view_all`, or a caller from business B, when they read the calendar of A, then they are refused as before", async () => {
    const [a, b] = [await newShop(), await newShop()];
    const mike = await newTech(a, "Mike");
    await addJob(a, "accepted", 41, mike.id);

    const byTech = await call(mike.id, calendarPath(a, ALL));
    const byOther = await call(b.owner, calendarPath(a, ALL));

    const texts = [await byTech.text(), await byOther.text()];
    expect([byTech.status, byOther.status]).toEqual([403, 404]);
    expect(texts.map(errorCode)).toEqual(["permission_denied", "not_found"]);
    expect(texts.join()).not.toContain(ADDRESS);
  });
});
