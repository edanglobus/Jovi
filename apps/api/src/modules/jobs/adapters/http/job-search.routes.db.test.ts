// Spec: agent-os/specs/2026-12-14-2130-search-filters (B24). Runs with `pnpm test:db` on a real
// Postgres as a login copy of jovi_api: who sees which job through the real route, and the speed
// line of v0-acceptance (10,000 jobs, under 1 second). The scenario rules are in
// supabase/tests/job_search.sql.
import { randomUUID } from "node:crypto";
import type { ApiError, JobSearchPage } from "@jovi/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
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
    on conflict (business_id, phone) where deleted_at is null do update set name = excluded.name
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
    expect(ownerAll.totals).toEqual([{ businessId: a.businessId, jobs: 3, amountCents: 0 }]);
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

  it("given 10,000 jobs in one business, when the owner searches 4 phone digits, part of a street, part of a name, or tech + cash + this month, then each answer comes in under 1 second", async () => {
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
    const searches = [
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
      expect(((await response.json()) as JobSearchPage).totals[0]?.jobs).toBeGreaterThan(0);
      expect(took).toBeLessThan(1000);
    }
  }, 120_000);
});
