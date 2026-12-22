// B458 on a real Postgres: what analytics.owner_insights answers is what the API reads. The numbers
// are in supabase/tests/owner_insights.sql, the titles in owner-insights.routes.test.ts.
// Spec: agent-os/specs/2026-12-23-0004-owner-insights-api
import { randomUUID } from "node:crypto";
import type { ApiError, MonthInsights, OwnerInsights } from "@jovi/shared";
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

/** A $200 job the owner closed just now at 40%, written as the database owner. */
async function doneJob({ ownerId, businessId }: { ownerId: string; businessId: string }) {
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
           business_share_cents = 12000, closed_at = now(), closed_by = ${ownerId}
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
