// B463 on a real Postgres: what analytics.money_to_act_on answers is what the API reads, and it
// matches the Jobs table. The rules are in supabase/tests/money_to_act_on.sql.
// Spec: agent-os/specs/2026-12-24-0530-insights-to-act-on
import { randomUUID } from "node:crypto";
import { type ApiError, type MoneyToActOn, searchJobsTable } from "@jovi/shared";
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
  const headers = { authorization: `Bearer ${bearer}`, "content-type": "application/json" };
  return {
    ownerId,
    businessId,
    get: (id = businessId) =>
      app.request(`/v1/insights/money-to-act-on?businessId=${id}`, { headers }),
    table: () =>
      app.request(searchJobsTable.path, {
        method: "POST",
        headers,
        body: JSON.stringify({ businessId, withUnpaid: true, unpaid: true }),
      }),
  };
}

/** A done job with a sent, unpaid invoice and a sent estimate, written as the database owner. */
async function billedJob(
  { ownerId, businessId }: { ownerId: string; businessId: string },
  cents: number,
) {
  const jobId = randomUUID();
  const customerId = randomUUID();
  await db.admin`
    insert into customers.customers (id, business_id, phone, name, last_address, job_count)
    values (${customerId}, ${businessId}, '+15125580199', 'Carla', '1 Main St', 1)
    on conflict do nothing`;
  await db.admin`
    insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by)
    select ${jobId}, ${businessId}, c.id, t.id, '1 Main St', ${ownerId}
      from jobs.job_types t, customers.customers c
     where t.business_id = ${businessId} and c.business_id = ${businessId} order by t.sort limit 1`;
  await db.admin`update jobs.jobs set status = 'accepted', tech_id = ${ownerId} where id = ${jobId}`;
  await db.admin`update jobs.jobs set status = 'on_the_way' where id = ${jobId}`;
  await db.admin`update jobs.jobs set status = 'arrived' where id = ${jobId}`;
  await db.admin`
    update jobs.jobs set status = 'done', amount_cents = ${cents}, payment_method = 'cash',
           paid_to = 'tech', tech_percent = 40, tech_share_cents = ${cents * 0.4},
           business_share_cents = ${cents * 0.6}, closed_at = now(), closed_by = ${ownerId}
     where id = ${jobId}`;
  await db.admin.begin(async (sql) => {
    await sql`set local session_replication_role = replica`;
    await sql`
      insert into documents.invoices (id, business_id, job_id, number, version, status,
        tax_basis_points, subtotal_cents, tax_cents, total_cents, created_by, sent_at, business_name)
      select ${randomUUID()}, ${businessId}, ${jobId}, 1000 + count(*) + 1, 1, 'sent', 0, ${cents}, 0,
             ${cents}, ${ownerId}, now(), 'Key Pro'
        from documents.invoices where business_id = ${businessId}`;
    await sql`
      insert into jobs.estimates (id, business_id, job_id, number, version, status, tax_basis_points,
        valid_days, subtotal_cents, tax_cents, total_cents, created_by, sent_at, valid_until)
      select ${randomUUID()}, ${businessId}, ${jobId}, 1000 + count(*) + 1, 1, 'sent', 0, 14, ${cents},
             0, ${cents}, ${ownerId}, now(), now() + interval '14 days'
        from jobs.estimates where business_id = ${businessId}`;
  });
}

describe("GET /v1/insights/money-to-act-on on a real database", () => {
  it("given unpaid invoices, then the total is the same as the Jobs table's unpaid total", async () => {
    const olive = await shop("+15125580301");
    await billedJob(olive, 20_000);
    await billedJob(olive, 9_500);

    const response = await olive.get();
    const table = (await (await olive.table()).json()) as { totals: { unpaidCents: number } };

    expect(response.status, await response.clone().text()).toBe(200);
    const { unpaid } = (await response.json()) as MoneyToActOn;
    expect(unpaid.totalCents).toBe(29_500);
    expect(unpaid.totalCents).toBe(table.totals.unpaidCents);
  });

  it("given an owner of two businesses, when they ask for one, then no money or estimate of the other is in it", async () => {
    const olive = await shop("+15125580302");
    const other = await shop("+15125580303");
    await billedJob(olive, 20_000);
    await billedJob(other, 77_000);
    await db.admin`
      insert into identity.memberships (business_id, user_id, role_id)
      select ${other.businessId}, ${olive.ownerId}, id from identity.roles
       where business_id = ${other.businessId} and key = 'owner'`;

    const response = await olive.get();

    expect(response.status, await response.clone().text()).toBe(200);
    const { unpaid, estimates } = (await response.json()) as MoneyToActOn;
    expect(unpaid.totalCents).toBe(20_000);
    expect(estimates.results.map((one) => one.totalCents)).toEqual([20_000, 0, 0]);
  });

  it("given a person who lost `analytics.view_all` after the token was issued, then the answer is 403 `permission_denied`", async () => {
    const olive = await shop("+15125580304");
    await db.admin`
      delete from identity.role_permissions
       where business_id = ${olive.businessId} and permission_key = 'analytics.view_all'`;

    const response = await olive.get();

    expect(response.status).toBe(403);
    expect(((await response.json()) as ApiError).error.code).toBe("permission_denied");
  });

  it("given a person who was removed after the token, then the answer is 404 `not_found`", async () => {
    const olive = await shop("+15125580305");
    const before = await olive.get();
    expect(before.status, await before.clone().text()).toBe(200);
    await db.admin`
      update identity.memberships set active = false, deleted_at = now()
       where business_id = ${olive.businessId} and user_id = ${olive.ownerId}`;

    const response = await olive.get();

    expect(response.status, await response.clone().text()).toBe(404);
    expect(((await response.json()) as ApiError).error.code).toBe("not_found");
  });
});
