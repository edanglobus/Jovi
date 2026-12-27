// Spec: agent-os/specs/2026-12-22-1800-jobs-table-api (B371). Runs with `pnpm test:db` on a real
// Postgres as a login copy of jovi_api, through the real route. The exact minutes of the "late"
// and "needs you" rules are in supabase/tests/jobs_table.sql; refusals before the database are
// in jobs-table.routes.test.ts.
import { randomUUID } from "node:crypto";
import type { ApiError, JobFilters, JobStatus, JobsTablePage, JobsTableRow } from "@jovi/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Db, Query } from "../../../../platform/db";
import { startTestDb, type TestDb } from "../../../../platform/testing";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const MINUTE = 60_000;

let db: TestDb;

beforeAll(async () => {
  db = await startTestDb();
}, 120_000);

afterAll(async () => {
  await db?.stop();
});

// The database clock is the real one, so each business sits in a zone where it is now early
// afternoon: "an hour ago" and "in two hours" are always today. Never offset 0, so a local day
// is never a UTC day.
const utcHour = new Date().getUTCHours();
const offset = utcHour === 12 ? 1 : 12 - utcHour;
const middayZone = `Etc/GMT${offset > 0 ? "-" : "+"}${Math.abs(offset)}`; // POSIX: sign turned
const midnight = Math.floor((Date.now() + offset * HOUR) / DAY) * DAY - offset * HOUR;

/** A local time: days from today, and the hour. */
const local = (days: number, hour: number) => new Date(midnight + days * DAY + hour * HOUR);
/** The local date, days from today. */
const date = (days: number) =>
  new Date(midnight + days * DAY + offset * HOUR).toISOString().slice(0, 10);
const ago = (minutes: number) => new Date(Date.now() - minutes * MINUTE);

let phones = 0;
const newPhone = () => `+1555${String(3_710_000 + ++phones)}`;

interface Shop {
  businessId: string;
  owner: string;
}

/** A business and its owner, made through the API as a pilot owner would. */
async function newShop(timeZone = middayZone): Promise<Shop> {
  const owner = await db.signUp(newPhone());
  const businessId = randomUUID();
  const created = await db.app().request("/v1/businesses", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${(await db.tokenFor(owner)).bearer}`,
    },
    body: JSON.stringify({
      id: businessId,
      name: "Key Pro",
      timeZone: "America/Chicago",
      tradePack: "locksmith",
    }),
  });
  expect(created.status).toBe(201);
  await db.admin`update identity.businesses set time_zone = ${timeZone} where id = ${businessId}`;
  return { businessId, owner };
}

/** Puts a person in the business under an existing role. */
async function join(businessId: string, userId: string, roleKey: string) {
  await db.admin`
    insert into identity.memberships (business_id, user_id, role_id)
    select ${businessId}, ${userId}, id from identity.roles
     where business_id = ${businessId} and key = ${roleKey}`;
}

async function newTech(shop: Shop, name: string) {
  const phone = newPhone();
  const id = await db.signUp(phone);
  await db.admin`update identity.users set name = ${name} where id = ${id}`;
  await join(shop.businessId, id, "technician");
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
  await join(shop.businessId, id, "office");
  return id;
}

interface JobSeed {
  status: JobStatus;
  start: Date;
  /** When the status last changed; now when left out. */
  since?: Date;
  tech?: string;
  quoted?: number;
  /** Done jobs only. */
  amount?: number;
  method?: string;
  /** 800 is 8%. */
  rate?: number;
  closedAt?: Date;
  customer?: { name: string; phone: string };
  address?: string;
  notes?: string;
  leadSource?: string;
  jobTypeId?: string;
  deleted?: boolean;
  /** Canceled jobs only. */
  cancelReason?: string;
  /** The next free one when left out. */
  number?: number;
}

let jobNumber = 2000;

/** What a job of this status holds about its end; every other column stays empty. */
function closing(seed: JobSeed) {
  const { status, start, amount = 10_000, method = "cash", closedAt = start } = seed;
  if (status === "canceled") {
    return { closed_at: closedAt, cancel_reason: seed.cancelReason ?? null };
  }
  if (status !== "done") return {};
  return {
    closed_at: closedAt,
    amount_cents: amount,
    payment_method: method,
    paid_to: "business",
    tech_percent: 0,
    tech_share_cents: 0,
    business_share_cents: amount,
    ...(seed.rate !== undefined && {
      tax_basis_points: seed.rate,
      tax_cents: Math.floor((amount * seed.rate + 5000) / 10_000),
    }),
  };
}

/** One job written as it stands, triggers off: a job on the way for an hour can't be walked there. */
async function addJob(shop: Shop, seed: JobSeed): Promise<string> {
  const id = randomUUID();
  const { name, phone } = seed.customer ?? { name: "Carla Reed", phone: "+15558880000" };
  await db.admin.begin(async (tx) => {
    await tx.unsafe("set local session_replication_role = replica");
    const [customer] = await tx<{ id: string }[]>`
      insert into customers.customers (business_id, phone, name, job_count)
      values (${shop.businessId}, ${phone}, ${name}, 1)
      on conflict (business_id, phone) where deleted_at is null and not passed do update set name = excluded.name
      returning id`;
    const [type] = await tx<{ id: string }[]>`
      select id from jobs.job_types where business_id = ${shop.businessId} order by id limit 1`;
    const row = {
      id,
      business_id: shop.businessId,
      customer_id: customer?.id,
      job_type_id: seed.jobTypeId ?? type?.id,
      address: seed.address ?? "1 Main St",
      notes: seed.notes ?? null,
      lead_source: seed.leadSource ?? null,
      created_by: shop.owner,
      created_at: new Date(seed.start.getTime() - DAY),
      scheduled_at: seed.start,
      status: seed.status,
      status_changed_at: seed.since ?? new Date(),
      tech_id: seed.tech ?? null,
      quoted_price_cents: seed.quoted ?? null,
      number: seed.number ?? ++jobNumber,
      duration_minutes: 60,
      deleted_at: seed.deleted ? new Date() : null,
      ...closing(seed),
    };
    await tx`insert into jobs.jobs ${tx(row as Record<string, unknown>)}`;
  });
  return id;
}

const post = async (path: string, bearer: string, body: unknown, app = db.app()) =>
  app.request(path, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${bearer}` },
    body: JSON.stringify(body),
  });

const askTable = async (userId: string, body: unknown) =>
  post("/v1/jobs-table/search", (await db.tokenFor(userId)).bearer, body);

/** The table as the owner sees it, or as `userId`. */
async function readTable(shop: Shop, body: object = {}, userId = shop.owner) {
  const response = await askTable(userId, { businessId: shop.businessId, ...body });
  expect(response.status).toBe(200);
  return (await response.json()) as JobsTablePage;
}

async function readAllPages(shop: Shop, limit: number) {
  const pages = [await readTable(shop, { limit })];
  for (let cursor = pages[0]?.nextCursor; cursor; cursor = pages.at(-1)?.nextCursor) {
    if (pages.length > 50) throw new Error("the pages never end");
    pages.push(await readTable(shop, { limit, cursor }));
  }
  return pages;
}

const ids = (page: { items: { id: string }[] }) => page.items.map((item) => item.id);

function rowOf(page: JobsTablePage, id: string): JobsTableRow {
  const row = page.items.find((item) => item.id === id);
  if (!row) throw new Error(`job ${id} is not on the page`);
  return row;
}

const errorCode = async (response: Response) => ((await response.json()) as ApiError).error.code;

describe("Jobs table: late and needs you", () => {
  it("Given an accepted job 14 minutes past its start, when the table is read, then `lateSince` is null; at 15 minutes it is the start", async () => {
    const shop = await newShop();
    const { id: tech } = await newTech(shop, "Mike");
    const start = ago(15);
    const almost = await addJob(shop, { status: "accepted", start: ago(14), tech });
    const late = await addJob(shop, { status: "accepted", start, tech });

    const page = await readTable(shop);

    expect(rowOf(page, almost)).toMatchObject({ lateSince: null, needsYou: null });
    expect(rowOf(page, late)).toMatchObject({ lateSince: start.toISOString(), needsYou: "late" });
  });

  it("Given a job on the way for 59 minutes, when the table is read, then it is not late; at 60 minutes it is, counted from its start, or from when the tech set off if the start has not come yet", async () => {
    const shop = await newShop();
    const { id: tech } = await newTech(shop, "Mike");
    const [start, setOff] = [ago(20), ago(60)];
    const onTheWay = { status: "on_the_way", tech } as const;
    const almost = await addJob(shop, { ...onTheWay, start, since: ago(59) });
    const late = await addJob(shop, { ...onTheWay, start, since: setOff });
    const early = await addJob(shop, { ...onTheWay, start: ago(-60), since: setOff });

    const page = await readTable(shop);

    expect(rowOf(page, almost).lateSince).toBeNull();
    expect(rowOf(page, late).lateSince).toBe(start.toISOString());
    expect(rowOf(page, early).lateSince).toBe(setOff.toISOString());
  });

  it("Given an accepted job from yesterday, then it is listed once, as `late`", async () => {
    const shop = await newShop();
    const { id: tech } = await newTech(shop, "Mike");
    const id = await addJob(shop, { status: "accepted", start: local(-1, 9), tech });

    const page = await readTable(shop);

    expect(page.items.map((item) => [item.id, item.needsYou])).toEqual([[id, "late"]]);
    expect(page.groups).toEqual([{ day: null, jobs: 1, totalCents: 0 }]);
  });

  it("Given 23:30 yesterday and 00:30 today in the business time zone, on the same UTC day, then only the first counts as an earlier day", async () => {
    const shop = await newShop();
    const { id: tech } = await newTech(shop, "Mike");
    const [before, after] = [local(-1, 23.5), local(0, 0.5)];
    const yesterday = await addJob(shop, { status: "arrived", start: before, tech });
    const today = await addJob(shop, { status: "arrived", start: after, tech });

    const page = await readTable(shop);

    expect(before.getUTCDate()).toBe(after.getUTCDate());
    expect(rowOf(page, yesterday)).toMatchObject({ day: date(-1), needsYou: "not_closed" });
    expect(rowOf(page, today)).toMatchObject({ day: date(0), needsYou: null });
    expect([page.today, page.timeZone]).toEqual([date(0), middayZone]);
  });
});

describe("Jobs table: rows", () => {
  it("Given an open job with a quoted price, then `quotedPriceCents` is that price and `amountCents` is null; with no price both are null", async () => {
    const shop = await newShop();
    const priced = await addJob(shop, { status: "new", start: local(1, 9), quoted: 15_000 });
    const unpriced = await addJob(shop, { status: "new", start: local(1, 10) });

    const page = await readTable(shop);

    expect(rowOf(page, priced)).toMatchObject({ quotedPriceCents: 15_000, amountCents: null });
    expect(rowOf(page, unpriced)).toMatchObject({ quotedPriceCents: null, amountCents: null });
  });

  it("Given a done job with a quoted price, then `amountCents` is what was charged and `quotedPriceCents` is null", async () => {
    const shop = await newShop();
    const start = local(-1, 9);
    const id = await addJob(shop, { status: "done", start, quoted: 15_000, amount: 18_000 });

    const page = await readTable(shop);

    expect(rowOf(page, id)).toMatchObject({ amountCents: 18_000, quotedPriceCents: null });
  });

  it("Given an accepted, on the way or arrived job, then `techPhone` is the tech's saved phone, or null when none is saved", async () => {
    const shop = await newShop();
    const mike = await newTech(shop, "Mike");
    const dani = await newTech(shop, "Dani");
    await db.admin`update identity.users set phone = null where id = ${dani.id}`;
    const start = local(1, 9);
    for (const status of ["accepted", "on_the_way", "arrived"] as const) {
      await addJob(shop, { status, start, tech: mike.id });
      await addJob(shop, { status, start, tech: dani.id });
    }

    const page = await readTable(shop);

    const seen = page.items.map((item) => `${item.techName} ${item.status} ${item.techPhone}`);
    expect(seen.sort()).toEqual([
      "Dani accepted null",
      "Dani arrived null",
      "Dani on_the_way null",
      `Mike accepted ${mike.phone}`,
      `Mike arrived ${mike.phone}`,
      `Mike on_the_way ${mike.phone}`,
    ]);
  });

  it("Given the owner's own job, then `techPhone` is null: nobody calls themselves (B882)", async () => {
    const shop = await newShop();
    await db.admin`update identity.users set phone = '+15125550199' where id = ${shop.owner}`;
    const id = await addJob(shop, {
      status: "accepted",
      start: local(1, 9),
      tech: shop.owner,
    });

    expect(rowOf(await readTable(shop), id)).toMatchObject({ techPhone: null });
  });

  it("Given a done or canceled job, or one with no tech, then `techPhone` is null", async () => {
    const shop = await newShop();
    const { id: tech } = await newTech(shop, "Mike");
    await addJob(shop, { status: "done", start: local(-1, 9), tech });
    await addJob(shop, { status: "canceled", start: local(-1, 10), tech });
    await addJob(shop, { status: "new", start: local(1, 9) });

    const page = await readTable(shop);

    expect(page.items.map((item) => item.techPhone)).toEqual([null, null, null]);
  });

  it("Given a tech erased from the business, then `techName` and `techPhone` are null", async () => {
    const shop = await newShop();
    const erased = await newTech(shop, "Erased Ed");
    const id = await addJob(shop, { status: "accepted", start: local(1, 9), tech: erased.id });
    await db.admin`
      insert into identity.erased_members (business_id, user_id, erased_at)
      values (${shop.businessId}, ${erased.id}, now())`;

    const page = await readTable(shop);

    expect(rowOf(page, id)).toMatchObject({ techName: null, techPhone: null });
  });

  it("Given an erased tech who joined the business again, then `techName` and `techPhone` show again", async () => {
    const shop = await newShop();
    const back = await newTech(shop, "Back Ben");
    const id = await addJob(shop, { status: "accepted", start: local(1, 9), tech: back.id });
    // Erased an hour ago: the membership made then has ended, the one of now came after.
    await db.admin`
      update identity.memberships set created_at = now() - interval '2 hours', deleted_at = now()
       where business_id = ${shop.businessId} and user_id = ${back.id}`;
    await db.admin`
      insert into identity.erased_members (business_id, user_id, erased_at)
      values (${shop.businessId}, ${back.id}, now() - interval '1 hour')`;
    const erased = await readTable(shop);
    await join(shop.businessId, back.id, "technician");

    const rejoined = await readTable(shop);

    expect(rowOf(erased, id)).toMatchObject({ techName: null, techPhone: null });
    expect(rowOf(rejoined, id)).toMatchObject({ techName: "Back Ben", techPhone: back.phone });
  });

  it("Given a job at 23:30 local time that is the next day in UTC, then `day` is the local day", async () => {
    const shop = await newShop("America/Chicago");
    const id = await addJob(shop, { status: "new", start: new Date("2031-03-05T05:30:00Z") });

    const page = await readTable(shop);

    expect(rowOf(page, id)).toMatchObject({ day: "2031-03-04", start: "2031-03-05T05:30:00.000Z" });
  });
});

describe("Jobs table: groups and order", () => {
  it("Given jobs that need you, then they come first: late, then no tech, then not closed, each by start", async () => {
    const shop = await newShop();
    const { id: tech } = await newTech(shop, "Mike");
    // Written out of order, so neither the ids nor the insert order can give the answer.
    const today = await addJob(shop, { status: "done", start: local(0, 1), tech });
    const openToday = await addJob(shop, { status: "arrived", start: local(-1, 9), tech });
    const openBefore = await addJob(shop, { status: "arrived", start: local(-3, 9), tech });
    const noTechLater = await addJob(shop, { status: "new", start: local(2, 9) });
    const noTechToday = await addJob(shop, { status: "offered", start: local(0, 20) });
    const lateNow = await addJob(shop, { status: "accepted", start: ago(40), tech });
    const lateBefore = await addJob(shop, { status: "accepted", start: local(-1, 9), tech });

    const page = await readTable(shop);

    expect(ids(page)).toEqual([
      lateBefore,
      lateNow,
      noTechToday,
      noTechLater,
      openBefore,
      openToday,
      today,
    ]);
  });

  it("Given a job today that needs you, then it is in the Needs you group only and today's group does not count it", async () => {
    const shop = await newShop();
    await addJob(shop, { status: "new", start: local(0, 20), quoted: 5000 });
    await addJob(shop, { status: "done", start: local(0, 9), amount: 7000 });

    const page = await readTable(shop);

    expect(page.items).toHaveLength(2);
    expect(page.groups).toEqual([
      { day: null, jobs: 1, totalCents: 5000 },
      { day: date(0), jobs: 1, totalCents: 7000 },
    ]);
  });

  it("Given other jobs, then today comes next, then days ahead nearest first, then earlier days newest first, and inside a day the earliest start first", async () => {
    const shop = await newShop();
    const { id: tech } = await newTech(shop, "Mike");
    const accepted = { status: "accepted", tech } as const;
    const done = { status: "done", tech } as const;
    const older = await addJob(shop, { ...done, start: local(-5, 9) });
    const yesterdayLate = await addJob(shop, { ...done, start: local(-1, 15) });
    const yesterdayEarly = await addJob(shop, { ...done, start: local(-1, 8) });
    const farAhead = await addJob(shop, { ...accepted, start: local(3, 9) });
    const tomorrowLate = await addJob(shop, { ...accepted, start: local(1, 15) });
    const tomorrowEarly = await addJob(shop, { ...accepted, start: local(1, 8) });
    const todayLate = await addJob(shop, { ...accepted, start: local(0, 20) });
    const todayEarly = await addJob(shop, { ...done, start: local(0, 8) });
    const needsYou = await addJob(shop, { status: "new", start: local(4, 9) });

    const page = await readTable(shop);

    expect(ids(page)).toEqual([
      needsYou,
      todayEarly,
      todayLate,
      tomorrowEarly,
      tomorrowLate,
      farAhead,
      yesterdayEarly,
      yesterdayLate,
      older,
    ]);
    expect(page.groups.map((group) => group.day)).toEqual([
      null,
      date(0),
      date(1),
      date(3),
      date(-1),
      date(-5),
    ]);
  });

  it("Given a group longer than the page, then its `jobs` and `totalCents` cover the whole group on both pages", async () => {
    const shop = await newShop();
    for (const hour of [8, 9, 10]) {
      await addJob(shop, { status: "done", start: local(-1, hour), amount: 1000 * hour });
    }

    const pages = await readAllPages(shop, 2);

    const whole = [{ day: date(-1), jobs: 3, totalCents: 27_000 }];
    expect(pages.map((page) => page.items.length)).toEqual([2, 1]);
    expect(pages.map((page) => page.groups)).toEqual([whole, whole]);
  });

  it("Given a page, then `groups` lists only the groups with a row on it, in the order of the rows", async () => {
    const shop = await newShop();
    await addJob(shop, { status: "done", start: local(-1, 9) });
    await addJob(shop, { status: "done", start: local(0, 9) });
    await addJob(shop, { status: "new", start: local(1, 9) });

    const pages = await readAllPages(shop, 2);

    const days = pages.map((page) => page.groups.map((group) => group.day));
    expect(days).toEqual([[null, date(0)], [date(-1)]]);
  });

  it("Given no matching job, then `items` and `groups` are empty, `nextCursor` is null and the totals are 0", async () => {
    const shop = await newShop();
    await addJob(shop, { status: "new", start: local(1, 9), quoted: 5000 });

    const page = await readTable(shop, { q: "no such street" });

    expect(page).toMatchObject({
      items: [],
      groups: [],
      nextCursor: null,
      totals: { jobs: 0, totalCents: 0, paidCents: 0, unpaidCents: 0, stillToDoCents: 0 },
      needsYouJobs: 0,
      allJobs: 1,
    });
  });
});

describe("Jobs table: totals over the whole filter", () => {
  const designTotals = {
    jobs: 8,
    totalCents: 153_000,
    paidCents: 93_000,
    unpaidCents: 0,
    stillToDoCents: 60_000,
  };

  /** The 8 jobs of design/v4/jobs-table.png. */
  async function designShop() {
    const shop = await newShop();
    const { id: tech } = await newTech(shop, "Carlos Mendez");
    const jobs: JobSeed[] = [
      { status: "new", start: local(0, 20), quoted: 15_000 }, // Kevin Brooks
      { status: "on_the_way", start: ago(40), since: ago(65), tech, quoted: 32_000 }, // Linda Park
      { status: "done", start: local(-3, 14), tech, amount: 9500 }, // Grace Kim
      { status: "done", start: local(0, 9), tech, amount: 24_000 }, // James Carter
      { status: "done", start: local(0, 10.5), tech, amount: 18_500 }, // Sarah Miller
      { status: "accepted", start: local(0, 17.25), tech, quoted: 13_000 }, // Omar Haddad
      { status: "canceled", start: local(-1, 11), tech, quoted: 20_000 }, // Tom Becker
      { status: "done", start: local(-1, 16.25), tech, amount: 41_000 }, // Ana Lopez
    ];
    for (const job of jobs) await addJob(shop, job);
    return shop;
  }

  it("Given the 8 jobs of the design with Grace Kim's done job counted as paid, then the totals are 8 jobs, $1,530.00 total, $930.00 paid and $600.00 still to do", async () => {
    const shop = await designShop();

    const page = await readTable(shop);

    expect(page.totals).toEqual(designTotals);
    expect(page.needsYouJobs).toBe(2);
  });

  it("Given a limit of 2, then the totals are the same on every page", async () => {
    const shop = await designShop();

    const pages = await readAllPages(shop, 2);

    expect(pages.map((page) => page.totals)).toEqual(Array(4).fill(designTotals));
  });

  it("Given all pages, then the groups' jobs and money add up to the totals", async () => {
    const shop = await designShop();

    const pages = await readAllPages(shop, 3);

    // A group cut by a page comes again with the same numbers: count it once.
    const groups = new Map(pages.flatMap((page) => page.groups).map((group) => [group.day, group]));
    const sum = { jobs: 0, totalCents: 0 };
    for (const group of groups.values()) {
      sum.jobs += group.jobs;
      sum.totalCents += group.totalCents;
    }
    expect(sum).toEqual({ jobs: designTotals.jobs, totalCents: designTotals.totalCents });
  });

  it("Given a canceled job with a quoted price, then it counts as a job and adds no money", async () => {
    const shop = await newShop();
    const id = await addJob(shop, { status: "canceled", start: local(-1, 9), quoted: 20_000 });

    const page = await readTable(shop);

    expect(page.totals).toEqual({
      jobs: 1,
      totalCents: 0,
      paidCents: 0,
      unpaidCents: 0,
      stillToDoCents: 0,
    });
    expect(page.groups).toEqual([{ day: date(-1), jobs: 1, totalCents: 0 }]);
    expect(rowOf(page, id).quotedPriceCents).toBeNull();
  });

  it("Given an open job with no quoted price, then it counts as a job and adds 0", async () => {
    const shop = await newShop();
    await addJob(shop, { status: "new", start: local(1, 9) });
    await addJob(shop, { status: "new", start: local(1, 10), quoted: 5000 });

    const page = await readTable(shop);

    expect(page.totals).toEqual({
      jobs: 2,
      totalCents: 5000,
      paidCents: 0,
      unpaidCents: 0,
      stillToDoCents: 5000,
    });
  });

  it("Given filters, then `allJobs` is still every job of the business, deleted ones left out", async () => {
    const shop = await newShop();
    await addJob(shop, { status: "done", start: local(-1, 9) });
    await addJob(shop, { status: "canceled", start: local(-2, 9) });
    await addJob(shop, { status: "new", start: local(1, 9) });
    await addJob(shop, { status: "new", start: local(1, 9), deleted: true });

    const page = await readTable(shop, { statuses: ["done"] });

    expect([page.totals.jobs, page.allJobs]).toEqual([1, 3]);
  });
});

describe("Jobs table: filters and pages", () => {
  describe("each filter", () => {
    let shop: Shop;
    let match: { tech: string; jobTypeId: string; customerId: string };

    beforeAll(async () => {
      shop = await newShop("America/Chicago");
      const mike = await newTech(shop, "Mike");
      const dani = await newTech(shop, "Dani");
      const types = await db.admin<{ id: string }[]>`
        select id from jobs.job_types where business_id = ${shop.businessId} order by id limit 2`;
      const [typeA, typeB] = types.map((type) => type.id);
      if (!typeA || !typeB) throw new Error("the trade pack has fewer than two job types");
      // Tuesday 09:20 in Chicago: the job every filter below finds, bar maxAmountCents, to and the cancel ones.
      const id = await addJob(shop, {
        status: "done",
        start: new Date("2026-03-03T15:20:00Z"),
        closedAt: new Date("2026-03-03T16:00:00Z"),
        tech: mike.id,
        amount: 20_000,
        method: "cash",
        leadSource: "google",
        jobTypeId: typeA,
        customer: { name: "Maria Lopez", phone: "+15557771234" },
        address: "2100 Ross Ave",
      });
      await addJob(shop, {
        status: "done",
        start: new Date("2026-02-05T19:00:00Z"),
        tech: dani.id,
        amount: 5000,
        method: "card",
        leadSource: "yelp",
        jobTypeId: typeB,
        address: "9 Elm Ct",
      });
      await addJob(shop, {
        status: "new",
        start: new Date("2031-03-06T19:00:00Z"),
        jobTypeId: typeB,
        address: "5 Oak St",
      });
      await addJob(shop, {
        status: "canceled",
        start: new Date("2026-02-11T19:00:00Z"),
        cancelReason: "Price too high",
        jobTypeId: typeB,
        address: "3 Pine St",
      });
      const [job] = await db.admin<{ customer_id: string }[]>`
        select customer_id from jobs.jobs where id = ${id}`;
      match = { tech: mike.id, jobTypeId: typeA, customerId: job?.customer_id ?? "" };
    }, 60_000);

    // One line per filter: a filter added to the job search does not compile until it is here.
    // `unpaid` needs invoices: adapters/db/jobs-table.repo.db.test.ts checks it on both lists.
    const filters: Record<Exclude<keyof JobFilters, "businessId" | "unpaid">, () => JobFilters> = {
      q: () => ({ q: "ross" }),
      statuses: () => ({ statuses: ["done"] }),
      techIds: () => ({ techIds: [match.tech] }),
      jobTypeIds: () => ({ jobTypeIds: [match.jobTypeId] }),
      customerId: () => ({ customerId: match.customerId }),
      paymentMethods: () => ({ paymentMethods: ["cash"] }),
      minAmountCents: () => ({ minAmountCents: 10_000 }),
      maxAmountCents: () => ({ maxAmountCents: 10_000 }),
      from: () => ({ from: "2026-03-01T00:00:00.000Z" }),
      to: () => ({ to: "2026-03-01T00:00:00.000Z" }),
      leadSources: () => ({ leadSources: ["google"] }),
      weekdays: () => ({ weekdays: [2] }),
      hours: () => ({ hours: [9] }),
      doneFrom: () => ({ doneFrom: "2026-03-01T00:00:00.000Z" }),
      doneTo: () => ({ doneTo: "2026-03-01T00:00:00.000Z" }),
      cancelKinds: () => ({ cancelKinds: ["price_too_high"] }),
      canceledFrom: () => ({ canceledFrom: "2026-02-01T00:00:00.000Z" }),
      canceledTo: () => ({ canceledTo: "2026-03-01T00:00:00.000Z" }),
    };

    it.each(Object.entries(filters))(
      "Given each filter of the job search (%s), when the table and `searchJobs` get the same one, then both find the same jobs",
      async (_, filter) => {
        const body = { businessId: shop.businessId, ...filter() };
        const { bearer } = await db.tokenFor(shop.owner);

        const table = await readTable(shop, body);
        const search = await post("/v1/jobs/search", bearer, body);

        const found = ids((await search.json()) as { items: { id: string }[] });
        // Some of the four jobs, never none or all: else the filter was not tested.
        expect([1, 2]).toContain(found.length);
        expect(ids(table).sort()).toEqual(found.sort());
        expect(table.totals.jobs).toBe(found.length);
      },
    );
  });

  it("Given `needsYou: true`, then only jobs that need you are listed and counted in the totals", async () => {
    const shop = await newShop();
    const id = await addJob(shop, { status: "new", start: local(1, 9), quoted: 5000 });
    await addJob(shop, { status: "done", start: local(0, 9), amount: 7000 });

    const page = await readTable(shop, { needsYou: true });

    expect(ids(page)).toEqual([id]);
    expect(page.groups).toEqual([{ day: null, jobs: 1, totalCents: 5000 }]);
    expect(page.totals).toEqual({
      jobs: 1,
      totalCents: 5000,
      paidCents: 0,
      unpaidCents: 0,
      stillToDoCents: 5000,
    });
  });

  it("Given `statuses` or `needsYou`, then `needsYouJobs` does not change; given another filter (dates, tech, text), then it counts only jobs that match it", async () => {
    const shop = await newShop();
    const { id: tech } = await newTech(shop, "Mike");
    await addJob(shop, { status: "accepted", start: local(-1, 9), tech, address: "7 Cedar Ct" });
    await addJob(shop, { status: "new", start: local(1, 9) });
    await addJob(shop, { status: "new", start: local(2, 9) });
    await addJob(shop, { status: "done", start: local(-1, 9), tech, address: "8 Cedar Ct" });
    const count = async (body: object) => (await readTable(shop, body)).needsYouJobs;

    const same = [
      await count({}),
      await count({ statuses: ["done"] }),
      await count({ statuses: ["new"] }),
      await count({ needsYou: true }),
    ];
    const fewer = [
      await count({ from: local(0, 0).toISOString() }),
      await count({ techIds: [tech] }),
      await count({ q: "cedar" }),
    ];

    expect(same).toEqual([3, 3, 3, 3]);
    expect(fewer).toEqual([2, 1, 1]);
  });

  it("Given a list longer than the limit, when every page is read by its cursor, then each job shows once and in order, also when two jobs start at the same moment", async () => {
    const shop = await newShop();
    const { id: tech } = await newTech(shop, "Mike");
    // Two of the same start in each kind of group.
    for (let twice = 0; twice < 2; twice++) {
      await addJob(shop, { status: "accepted", start: local(-1, 9), tech });
      await addJob(shop, { status: "new", start: local(1, 9) });
      await addJob(shop, { status: "arrived", start: local(-2, 9), tech });
      await addJob(shop, { status: "done", start: local(0, 9), tech });
      await addJob(shop, { status: "accepted", start: local(1, 9), tech });
      await addJob(shop, { status: "done", start: local(-1, 9), tech });
    }

    const whole = await readTable(shop, { limit: 50 });
    const byOne = await readAllPages(shop, 1);
    const byFive = await readAllPages(shop, 5);

    expect(new Set(ids(whole)).size).toBe(12);
    expect(byOne.flatMap(ids)).toEqual(ids(whole));
    expect(byFive.flatMap(ids)).toEqual(ids(whole));
  });

  it("Given a job that turns 15 minutes late after page one, when page two is read, then it stays in its first place and is not listed twice", async () => {
    const shop = await newShop();
    const { id: tech } = await newTech(shop, "Mike");
    const first = await addJob(shop, { status: "done", start: local(0, 1), tech });
    // Both turn late 15 seconds from now, time enough for a slow runner to read page one before:
    // one is on page one, one is on page two.
    const turnsLate = Date.now() + 15_000;
    const start = turnsLate - 15 * MINUTE;
    const shown = await addJob(shop, { status: "accepted", start: new Date(start), tech });
    const next = await addJob(shop, { status: "accepted", start: new Date(start + 1), tech });
    const last = await addJob(shop, { status: "accepted", start: local(0, 20), tech });

    const one = await readTable(shop, { limit: 2 });
    expect(Date.now()).toBeLessThan(turnsLate); // else this run was too slow to test anything
    await new Promise((done) => setTimeout(done, turnsLate + 500 - Date.now()));
    const two = await readTable(shop, { limit: 2, cursor: one.nextCursor });
    const fresh = await readTable(shop);

    expect(ids(one)).toEqual([first, shown]);
    expect(ids(two)).toEqual([next, last]);
    // The control: a new page one does put both in Needs you.
    expect(ids(fresh)).toEqual([shown, next, first, last]);
  }, 60_000);
});

describe("Jobs table: permissions", () => {
  it("Given a person who owns A and is a tech in B, when they ask for B, then the answer is 403; asking for A never shows or counts a job of B", async () => {
    const a = await newShop();
    const b = await newShop();
    await join(b.businessId, a.owner, "technician");
    const own = await addJob(a, { status: "new", start: local(1, 9), quoted: 5000 });
    await addJob(b, { status: "accepted", start: local(1, 9), tech: a.owner, quoted: 7000 });
    await addJob(b, { status: "new", start: local(1, 9), quoted: 9000 });

    const askedB = await askTable(a.owner, { businessId: b.businessId });
    const page = await readTable(a);

    expect(askedB.status).toBe(403);
    expect(await errorCode(askedB)).toBe("permission_denied");
    expect(ids(page)).toEqual([own]);
    expect(page.groups).toEqual([{ day: null, jobs: 1, totalCents: 5000 }]);
    expect(page).toMatchObject({
      totals: { jobs: 1, totalCents: 5000 },
      needsYouJobs: 1,
      allJobs: 1,
    });
  });

  it("Given a cursor from business A, when the owner of B uses it for B, then only jobs of B are listed and counted", async () => {
    const a = await newShop();
    const b = await newShop();
    for (const hour of [8, 9, 10]) await addJob(a, { status: "new", start: local(1, hour) });
    const own = await addJob(b, { status: "new", start: local(1, 11) });
    const cursor = (await readTable(a, { limit: 1 })).nextCursor;
    expect(cursor).not.toBeNull();

    const page = await readTable(b, { cursor });

    expect(ids(page)).toEqual([own]);
    expect(page).toMatchObject({ totals: { jobs: 1 }, needsYouJobs: 1, allJobs: 1 });
  });

  it("Given a caller who lost `job.view_all` after the token was issued, when they read the table, then the database refuses and the answer is 403", async () => {
    const shop = await newShop();
    await addJob(shop, { status: "new", start: local(1, 9) });
    const { bearer } = await db.tokenFor(shop.owner);
    const body = { businessId: shop.businessId };
    const before = await post("/v1/jobs-table/search", bearer, body);
    await db.admin`
      update identity.role_permissions set deleted_at = now()
       where business_id = ${shop.businessId} and permission_key = 'job.view_all'`;

    const after = await post("/v1/jobs-table/search", bearer, body);

    expect(before.status).toBe(200);
    expect(after.status).toBe(403);
    expect(await errorCode(after)).toBe("permission_denied");
  });

  it("Given `job.view_all` without `customer.view`, then on other people's jobs `customerName` and `address` are null and a search by customer name, phone, address or notes finds nothing", async () => {
    const shop = await newShop();
    const viewer = await memberWith(shop, ["job.view_all", "job.accept", "job.update_status"]);
    const { id: tech } = await newTech(shop, "Mike");
    const maria = {
      customer: { name: "Maria Lopez", phone: "+15557771234" },
      address: "2100 Ross Ave",
      notes: "gate code at side door",
    };
    const accepted = { status: "accepted", start: local(1, 9) } as const;
    const others = await addJob(shop, { ...accepted, ...maria, tech });
    const own = await addJob(shop, { ...accepted, tech: viewer });

    const page = await readTable(shop, {}, viewer);

    expect(rowOf(page, others)).toMatchObject({ customerName: null, address: null });
    expect(rowOf(page, own)).toMatchObject({ customerName: "Carla Reed", address: "1 Main St" });
    for (const q of ["lopez", "7771234", "ross", "side door"]) {
      const [asOwner, asViewer] = [
        await readTable(shop, { q }),
        await readTable(shop, { q }, viewer),
      ];
      expect([q, ids(asOwner)]).toEqual([q, [others]]);
      expect([q, ids(asViewer), asViewer.totals.jobs]).toEqual([q, [], 0]);
    }
  });

  it("Given `job.view_all` without `team.manage`, then `techPhone` is null", async () => {
    const shop = await newShop();
    const viewer = await memberWith(shop, ["job.view_all", "customer.view"]);
    const mike = await newTech(shop, "Mike");
    const id = await addJob(shop, { status: "accepted", start: local(1, 9), tech: mike.id });

    const [asOwner, asViewer] = [await readTable(shop), await readTable(shop, {}, viewer)];

    expect(rowOf(asOwner, id)).toMatchObject({ techName: "Mike", techPhone: mike.phone });
    expect(rowOf(asViewer, id)).toMatchObject({ techName: "Mike", techPhone: null });
  });
});

describe("Jobs table: nothing else changes", () => {
  it("Given a tech, when they call `searchJobs`, then their rows have no quoted price, tech phone or `needsYou`", async () => {
    const shop = await newShop();
    const { id: tech } = await newTech(shop, "Mike");
    const id = await addJob(shop, { status: "accepted", start: ago(40), tech, quoted: 5000 });

    const response = await post("/v1/jobs/search", (await db.tokenFor(tech)).bearer, {});

    const { items } = (await response.json()) as { items: { id: string }[] };
    expect(items.map((item) => item.id)).toEqual([id]);
    // The job has a quote; since B580 the row says null to who may not read it.
    expect(items[0]).toHaveProperty("quotedPriceCents", null);
    for (const key of ["techPhone", "needsYou", "lateSince"]) {
      expect(items[0]).not.toHaveProperty(key);
    }
  });
});

describe("Jobs table: cost", () => {
  /**
   * How often this transaction read jobs.jobs, per index, and by a full scan. Counted by Postgres
   * as the queries run: a plan made outside the function would only show the function call.
   */
  async function readsOfJobs(query: Query) {
    const rows = await query<{ name: string; reads: string }>(
      `select case when a.attname = 'business_id' then 'by business: ' else 'not by business: ' end
                || i.indexrelid::regclass::text as name,
              pg_stat_get_xact_numscans(i.indexrelid)::text as reads
         from pg_index i
         left join pg_attribute a on a.attrelid = i.indrelid and a.attnum = i.indkey[0]
        where i.indrelid = 'jobs.jobs'::regclass
        union all
       select 'full scan', pg_stat_get_xact_numscans('jobs.jobs'::regclass)::text`,
    );
    return new Map(rows.map((row) => [row.name, Number(row.reads)]));
  }

  it("Given 20 businesses with 500 jobs each, when the table's queries are planned, then `jobs.jobs` is read only through indexes that start with `business_id`, never a full scan", async () => {
    const shop = await newShop();
    const { id: tech } = await newTech(shop, "Mike");
    // One type for every business: keys are off, and the API wants a real type on the shop's rows.
    const [type] = await db.admin<{ id: string }[]>`
      select id from jobs.job_types where business_id = ${shop.businessId} limit 1`;
    // The shop and 19 others, as in supabase/tests/hot_query_plans.sql: 1 in 10 accepted, 1 in 10
    // new, the rest done, over 100 days.
    await db.admin.begin(async (tx) => {
      await tx.unsafe("set local session_replication_role = replica");
      await tx`
        insert into jobs.jobs (id, business_id, customer_id, job_type_id, status, address,
                               scheduled_at, created_by, created_at, tech_id, number,
                               duration_minutes)
        select gen_random_uuid(),
               case b when 1 then ${shop.businessId}::uuid else md5('business ' || b)::uuid end,
               gen_random_uuid(), ${type?.id ?? null}::uuid,
               case n % 10 when 0 then 'accepted' when 1 then 'new' else 'done' end,
               n || ' Main St', now() - make_interval(days => n % 100), ${shop.owner}::uuid,
               now() - make_interval(days => n % 100),
               case when n % 10 <> 1 then ${tech}::uuid end, 100000 + n, 60
          from generate_series(1, 20) b, generate_series(1, 500) n`;
    });
    await db.admin`analyze jobs.jobs`;
    const real = db.openDb(1);
    const used = new Set<string>();
    const counting: Db = {
      ...real,
      asCaller: (userId, work) =>
        real.asCaller(userId, async (query) => {
          const before = await readsOfJobs(query);
          const answer = await work(query);
          for (const [name, reads] of await readsOfJobs(query)) {
            if (reads > (before.get(name) ?? 0)) used.add(name);
          }
          return answer;
        }),
    };
    const { bearer } = await db.tokenFor(shop.owner);
    const app = db.app({ db: counting });

    for (const more of [{}, { needsYou: true }, { statuses: ["done"] }, { q: "main" }]) {
      const body = { businessId: shop.businessId, ...more };
      const response = await post("/v1/jobs-table/search", bearer, body, app);
      expect(response.status).toBe(200);
    }

    expect(used.size).toBeGreaterThan(0);
    expect([...used].filter((name) => !name.startsWith("by business: "))).toEqual([]);
  });
});

// Spec: agent-os/specs/2026-12-26-0900-tax-on-top/b721.md (B721).
describe("Jobs table: tax", () => {
  /** The done job's invoice as sent, tax in it. */
  async function sentInvoice(shop: Shop, jobId: string) {
    const id = randomUUID();
    await db.admin.begin(async (tx) => {
      await tx.unsafe("set local session_replication_role = replica");
      await tx`
        insert into documents.invoices (id, business_id, job_id, number, version, status,
                                        tax_basis_points, subtotal_cents, tax_cents, total_cents,
                                        created_by, sent_at, business_name)
        select ${id}, business_id, id, number, 1, 'sent', tax_basis_points, amount_cents, tax_cents,
               amount_cents + tax_cents, ${shop.owner}, now(), 'Key Pro'
          from jobs.jobs where id = ${jobId}`;
    });
    return id;
  }

  it("R3. Given a taxed done job, then the jobs table's paid sum and its day's sum have the tax, and marking its invoice paid moves the same money from unpaid to paid", async () => {
    const shop = await newShop();
    const start = local(-1, 10);
    const taxed = await addJob(shop, { status: "done", start, amount: 10_000, rate: 800 });
    const card = await addJob(shop, { status: "done", start, amount: 3000, rate: 825 });
    const invoiceId = await sentInvoice(shop, taxed);

    const unpaid = await readTable(shop, { withUnpaid: true });
    const { bearer } = await db.tokenFor(shop.owner);
    const paidNow = await db.app().request(`/v1/invoices/${invoiceId}/pay`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${bearer}`,
        "idempotency-key": randomUUID(),
      },
      body: JSON.stringify({ businessId: shop.businessId, paymentMethod: "card" }),
    });
    const paid = await readTable(shop, { withUnpaid: true });

    expect(paidNow.status, await paidNow.clone().text()).toBe(200);
    // 8.25% of $30.00 is 247.5 cents, half a cent up.
    expect(rowOf(unpaid, taxed)).toMatchObject({ amountCents: 10_000, taxCents: 800 });
    expect(rowOf(unpaid, card)).toMatchObject({ amountCents: 3000, taxCents: 248 });
    expect(unpaid.totals).toMatchObject({ paidCents: 3248, unpaidCents: 10_800 });
    expect(unpaid.groups).toEqual([
      { day: null, jobs: 1, totalCents: 10_800 },
      { day: date(-1), jobs: 1, totalCents: 3248 },
    ]);
    expect(paid.totals).toMatchObject({ paidCents: 14_048, unpaidCents: 0 });
    expect(paid.groups).toEqual([{ day: date(-1), jobs: 2, totalCents: 14_048 }]);
  });

  it("R2. Given a done job without a rate, then its tax is 0; an open or canceled job's is null", async () => {
    const shop = await newShop();
    const start = local(0, 9);
    const plain = await addJob(shop, { status: "done", start, amount: 5000 });
    const open = await addJob(shop, { status: "arrived", start, quoted: 7000 });
    const canceled = await addJob(shop, { status: "canceled", start });

    const page = await readTable(shop);

    expect([plain, open, canceled].map((id) => rowOf(page, id).taxCents)).toEqual([0, null, null]);
  });
});

// Spec: agent-os/specs/2026-12-26-2140-may-have-worked (B745).
describe("Jobs table: a job by its number", () => {
  const DONE = { status: "done", start: local(-1, 9) } as const;

  /** Job 1042, and three others that only hold "1042" somewhere else. */
  async function shopWith1042() {
    const shop = await newShop();
    const wanted = await addJob(shop, { ...DONE, number: 1042, amount: 7000 });
    const inPhone = await addJob(shop, {
      ...DONE,
      customer: { name: "Paul Ng", phone: "+12125551042" },
    });
    const inAddress = await addJob(shop, {
      ...DONE,
      address: "#1042 Elm St",
      customer: { name: "Ida Fox", phone: "+15558880001" },
    });
    // Canceled, so a filter can match this one and not job 1042.
    const inNotes = await addJob(shop, {
      ...DONE,
      status: "canceled",
      notes: "Same door as #1042",
      customer: { name: "Sam Hill", phone: "+15558880002" },
    });
    return { shop, wanted, others: [inPhone, inAddress, inNotes] };
  }

  it('Given job 1042 and other jobs with 1042 in the customer\'s phone, or "#1042" in the address or notes, when `number` is 1042, then only job 1042 is answered, and the totals count only it', async () => {
    const { shop, wanted } = await shopWith1042();

    const page = await readTable(shop, { number: 1042 });

    expect(ids(page)).toEqual([wanted]);
    expect(page.totals).toMatchObject({ jobs: 1, totalCents: 7000, paidCents: 7000 });
    expect(page.groups).toEqual([{ day: date(-1), jobs: 1, totalCents: 7000 }]);
  });

  it.each([
    ["a filter the job doesn't match", { number: 1042, statuses: ["canceled"] }],
    ["a number no job has", { number: 999_999 }],
  ])("Given `number` with %s, then the page is empty", async (_, body) => {
    const { shop } = await shopWith1042();

    const page = await readTable(shop, body);

    expect(page).toMatchObject({ items: [], groups: [], nextCursor: null, totals: { jobs: 0 } });
  });

  // A guard: it holds today.
  it('Given `q: "#1042"`, then those other jobs are still found too', async () => {
    const { shop, wanted, others } = await shopWith1042();

    const page = await readTable(shop, { q: "#1042" });

    expect(ids(page).sort()).toEqual([wanted, ...others].sort());
  });

  it("Given businesses A and B that both have a job 1042, when A's owner asks A for it, then only A's job is answered; when they ask B, then it is refused as today", async () => {
    const [a, b] = [await newShop(), await newShop()];
    const inA = await addJob(a, { ...DONE, number: 1042 });
    await addJob(a, { ...DONE, number: 1043 });
    await addJob(b, { ...DONE, number: 1042 });

    const own = await readTable(a, { number: 1042 });
    const other = await askTable(a.owner, { businessId: b.businessId, number: 1042 });

    expect(ids(own)).toEqual([inA]);
    expect([other.status, await errorCode(other)]).toEqual([404, "not_found"]);
  });
});
