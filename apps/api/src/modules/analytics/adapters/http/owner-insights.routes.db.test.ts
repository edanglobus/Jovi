// B458 (and B464, B459) on a real Postgres: what analytics.owner_insights answers is what the API reads. The numbers
// are in supabase/tests/owner_insights.sql, the titles in owner-insights.routes.test.ts.
// Spec: agent-os/specs/2026-12-23-0004-owner-insights-api
import { randomUUID } from "node:crypto";
import type {
  ApiError,
  CallAgain,
  MonthInsights,
  OwnerInsights,
  OwnMonth,
  OwnWeek,
  ReturningCustomers,
} from "@jovi/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startTestDb, type TestDb } from "../../../../platform/testing";

let db: TestDb;

beforeAll(async () => {
  db = await startTestDb();
}, 60_000);

afterAll(async () => {
  await db?.stop();
});

/** Olive's new business; `get` asks with the token she had right after making it. */
async function shop(phone: string) {
  const ownerId = await db.signUp(phone);
  const app = db.app({ db: db.openDb(2) });
  const businessId = randomUUID();
  const created = await app.request("/v1/businesses", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${(await db.tokenFor(ownerId)).bearer}`,
    },
    body: JSON.stringify({
      id: businessId,
      name: "Key Pro",
      timeZone: "America/Chicago",
      tradePack: "locksmith",
    }),
  });
  expect(created.status, await created.clone().text()).toBe(201);
  const { bearer } = await db.tokenFor(ownerId);
  const get = (path: string) =>
    app.request(`${path}?businessId=${businessId}`, {
      headers: { authorization: `Bearer ${bearer}` },
    });
  return { ownerId, businessId, get };
}

/** A $200 job the owner closed at 40%, just now or days ago, written as the database owner. */
async function doneJob(
  { ownerId, businessId }: { ownerId: string; businessId: string },
  daysAgo = 0,
) {
  const jobId = randomUUID();
  const customerId = randomUUID();
  await db.admin`
    insert into customers.customers (id, business_id, phone, name, last_address, job_count)
    values (${customerId}, ${businessId}, '+15125580199', 'Carla', '1 Main St', 1)`;
  await db.admin`
    insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by)
    select ${jobId}, ${businessId}, ${customerId}, t.id, '1 Main St', ${ownerId}
      from jobs.job_types t where t.business_id = ${businessId} order by t.sort limit 1`;
  await db.admin`update jobs.jobs set status = 'accepted', tech_id = ${ownerId} where id = ${jobId}`;
  await db.admin`update jobs.jobs set status = 'on_the_way' where id = ${jobId}`;
  await db.admin`update jobs.jobs set status = 'arrived' where id = ${jobId}`;
  await db.admin`
    update jobs.jobs set status = 'done', amount_cents = 20000, payment_method = 'cash',
           paid_to = 'tech', tech_percent = 40, tech_share_cents = 8000,
           business_share_cents = 12000,
           closed_at = now() - make_interval(days => ${daysAgo}), closed_by = ${ownerId}
     where id = ${jobId}`;
  return jobId;
}

describe("GET /v1/insights/owner on a real database", () => {
  it("given a month, then charged, jobs done, canceled and kept equal those of `getMonthInsights`", async () => {
    const olive = await shop("+15125580101");
    const jobId = await doneJob(olive);

    const response = await olive.get("/v1/insights/owner");
    const month = (await (await olive.get("/v1/insights/month")).json()) as MonthInsights;

    expect(response.status, await response.clone().text()).toBe(200);
    const body = (await response.json()) as OwnerInsights;
    expect(body.month).toBe(month.month);
    expect(body.numbers).toMatchObject({
      chargedCents: month.current.revenueCents,
      jobsDone: month.current.jobsDone,
      jobsCanceled: month.current.jobsCanceled,
      keptCents: month.current.businessProfitCents,
    });
    expect(body.numbers).toMatchObject({ chargedCents: 20000, keptCents: 12000, jobsDone: 1 });
    expect(body.firstJobs?.jobs.map((job) => job.jobId)).toEqual([jobId]);
  });

  it("given a person who lost `analytics.view_all` after the token was issued, then the answer is 403 `permission_denied`", async () => {
    const olive = await shop("+15125580102");
    await db.admin`
      delete from identity.role_permissions
       where business_id = ${olive.businessId} and permission_key = 'analytics.view_all'`;

    const response = await olive.get("/v1/insights/owner");

    expect(response.status).toBe(403);
    expect(((await response.json()) as ApiError).error.code).toBe("permission_denied");
  });
});

// B464 on the same real shop: the numbers are in supabase/tests/returning_customers.sql.
// Spec: agent-os/specs/2026-12-23-0007-returning-customers-api
describe("customers who come back on a real database", () => {
  it("given a month, then new and came back add up to the jobs, charged and kept of `getOwnerInsights`, to the cent", async () => {
    const olive = await shop("+15125580103");
    await doneJob(olive);

    const response = await olive.get("/v1/insights/returning-customers");
    const owner = (await (await olive.get("/v1/insights/owner")).json()) as OwnerInsights;

    expect(response.status, await response.clone().text()).toBe(200);
    const { numbers, newAndReturning } = (await response.json()) as ReturningCustomers;
    expect(numbers.new).toEqual({
      jobsDone: owner.numbers.jobsDone,
      chargedCents: owner.numbers.chargedCents,
      keptCents: owner.numbers.keptCents,
      averageCents: 20000,
    });
    expect(numbers.cameBack.jobsDone).toBe(0);
    expect(newAndReturning.months.at(-1)).toMatchObject({ cameBack: 0, new: 1 });
  });

  it("given a first job in the rate's months and a booked job, then its job type and tech have a row and the booked job is in expected", async () => {
    const olive = await shop("+15125580105");
    // 105 days ago is in the rate's 3 months on any day of the month.
    const jobId = await doneJob(olive, 105);
    await db.admin`
      insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, tech_id,
                             status, scheduled_at, quoted_price_cents)
      select ${randomUUID()}, business_id, customer_id, job_type_id, address, created_by, tech_id,
             'accepted', now(), 20000
        from jobs.jobs where id = ${jobId}`;
    const [type] = await db.admin`
      select t.id, t.name from jobs.job_types t
        join jobs.jobs j on j.job_type_id = t.id where j.id = ${jobId}`;

    const response = await olive.get("/v1/insights/returning-customers");

    expect(response.status, await response.clone().text()).toBe(200);
    const { comeBackRate, expected } = (await response.json()) as ReturningCustomers;
    const once = { firstJobs: 1, cameBack: 0, rateBasisPoints: 0 };
    expect(comeBackRate.jobTypes.rows).toEqual([
      { jobTypeId: type?.id, name: type?.name, ...once },
    ]);
    expect(comeBackRate.techs.rows).toMatchObject([{ techId: olive.ownerId, ...once }]);
    // Olive owns the shop and does the job: no split, the whole $200 is kept (B641).
    expect(expected).toEqual({ keptCents: 20000, jobsAdded: 1, jobsWithoutPrice: 0 });
  });

  it("given a customer with 2 finished jobs and none for 3 months, then they are to call again", async () => {
    const olive = await shop("+15125580104");
    const jobId = await doneJob(olive, 200);
    // The same customer's second job is a copy of the first.
    await db.admin`
      insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, status,
                             amount_cents, payment_method, paid_to, tech_percent, tech_share_cents,
                             business_share_cents, closed_at, closed_by)
      select ${randomUUID()}, business_id, customer_id, job_type_id, address, created_by, status,
             amount_cents, payment_method, paid_to, tech_percent, tech_share_cents,
             business_share_cents, closed_at, closed_by
        from jobs.jobs where id = ${jobId}`;

    const response = await olive.get("/v1/insights/call-again");
    const page = await olive.get("/v1/insights/returning-customers");

    expect(response.status, await response.clone().text()).toBe(200);
    const { total, customers } = (await response.json()) as CallAgain;
    expect([total, customers[0]?.name, customers[0]?.phone]).toEqual([1, "Carla", "+15125580199"]);
    const { callAgain, bestCustomers } = (await page.json()) as ReturningCustomers;
    expect([callAgain, bestCustomers?.rows[0]?.jobsDone]).toEqual([1, 2]);
  });
});

// B459 on the same real shop, Olive as the tech of her own job: the numbers are in
// supabase/tests/tech_pay_days.sql. Spec: agent-os/specs/2026-12-23-0031-tech-pay-days
describe("a tech's own pay on a real database", () => {
  it("given a job closed just now, then the month and the week of today both have it, with the same pay", async () => {
    const olive = await shop("+15125580106");
    const jobId = await doneJob(olive);

    const month = await olive.get("/v1/insights/own-month");
    const week = await olive.get("/v1/insights/own-week");

    expect(month.status, await month.clone().text()).toBe(200);
    expect(week.status, await week.clone().text()).toBe(200);
    const { numbers, days, throughDay, firstJobs } = (await month.json()) as OwnMonth;
    const { earningsCents, jobsDone, through, days: weekDays } = (await week.json()) as OwnWeek;
    expect(numbers).toMatchObject({ earningsCents: 8000, jobsDone: 1, daysWorked: 1 });
    expect(days.rows.at(-1)).toEqual({ day: throughDay, earningsCents: 8000, jobsDone: 1 });
    expect([earningsCents, jobsDone]).toEqual([8000, 1]);
    const today = weekDays.find((one) => one.day === through);
    expect(today?.jobs.map((job) => job.jobId)).toEqual([jobId]);
    expect(firstJobs?.jobs).toEqual(today?.jobs);
  });

  it("given a person who lost `balance.view_own` after the token was issued, then the answer is 403 `permission_denied`", async () => {
    const olive = await shop("+15125580107");
    await db.admin`
      delete from identity.role_permissions
       where business_id = ${olive.businessId} and permission_key = 'balance.view_own'`;

    const answers = [
      await olive.get("/v1/insights/own-month"),
      await olive.get("/v1/insights/own-week"),
    ];

    expect(answers.map((response) => response.status)).toEqual([403, 403]);
  });
});
