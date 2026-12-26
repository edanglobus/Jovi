// Specs: agent-os/specs/2026-12-14-2030-db-api-tests (acceptance "Permissions"),
// agent-os/specs/2026-12-15-0059-customer-erase (B59, route lines).
import { randomUUID } from "node:crypto";
import type { ApiError, CustomerCard, CustomerSearchPage, JobSearchPage } from "@jovi/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startTestDb, type TestDb } from "../../../../platform/testing";

let db: TestDb;

beforeAll(async () => {
  db = await startTestDb();
});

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

const lookup = (bearer: string, businessId: string, phone: string) =>
  db.app().request("/v1/customers/lookup", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${bearer}` },
    body: JSON.stringify({ businessId, phone }),
  });

const addCustomer = (businessId: string, phone: string, name: string) =>
  db.admin`
    insert into customers.customers (business_id, phone, name, last_address)
    values (${businessId}, ${phone}, ${name}, '9 Oak Ave, Austin')`;

describe("POST /v1/customers/lookup against the real database", () => {
  it("given owner A and owner B, when B looks up a customer phone in A's business, then B gets 404 not_found and nothing of A shows", async () => {
    const a = await ownerWithBusiness("+15125550301");
    const b = await ownerWithBusiness("+15125550302");
    await addCustomer(a.businessId, "+15125550399", "Carla");
    const bToken = await db.tokenFor(b.userId);

    const response = await lookup(bToken.bearer, a.businessId, "+15125550399");

    const text = await response.text();
    expect(response.status).toBe(404);
    expect((JSON.parse(text) as ApiError).error.code).toBe("not_found");
    expect(text).not.toContain("Carla");
    expect(text).not.toContain("9 Oak Ave");
    expect(text).not.toContain("5125550399");
  });

  it("given owner A's token taken while A's membership was active, when the membership is turned off and A looks up a customer in that business, then A gets 403 permission_denied and the answer does not show the database's message", async () => {
    const a = await ownerWithBusiness("+15125550311");
    await addCustomer(a.businessId, "+15125550398", "Dana");
    const staleToken = await db.tokenFor(a.userId);
    await db.admin`
      update identity.memberships set active = false
       where business_id = ${a.businessId} and user_id = ${a.userId}`;

    const response = await lookup(staleToken.bearer, a.businessId, "+15125550398");

    const text = await response.text();
    expect(staleToken.caller.businesses[a.businessId]).toContain("customer.view");
    expect(response.status).toBe(403);
    expect((JSON.parse(text) as ApiError).error.code).toBe("permission_denied");
    expect(text).not.toContain("only someone who sees customers can look one up");
    expect(text).not.toContain("Dana");
  });
});

/** A technician of the business, added as an invite would. */
async function techOf(businessId: string, phone: string, name = "Tech") {
  const userId = await db.signUp(phone);
  await db.admin`update identity.users set name = ${name} where id = ${userId}`;
  await db.admin`
    insert into identity.memberships (business_id, user_id, role_id, active)
    select ${businessId}, ${userId}, id, true from identity.roles
     where business_id = ${businessId} and key = 'technician'`;
  return userId;
}

/** Olga of the business's office: a role that creates jobs and sees customers. */
async function officeOf(businessId: string, phone: string) {
  const userId = await db.signUp(phone);
  await db.admin`update identity.users set name = 'Olga' where id = ${userId}`;
  const roleId = randomUUID();
  await db.admin`
    insert into identity.roles (id, business_id, key, name)
    values (${roleId}, ${businessId}, 'office', 'Office')`;
  await db.admin`
    insert into identity.role_permissions (business_id, role_id, permission_key)
    values (${businessId}, ${roleId}, 'job.create'), (${businessId}, ${roleId}, 'customer.view')`;
  await db.admin`
    insert into identity.memberships (business_id, user_id, role_id)
    values (${businessId}, ${userId}, ${roleId})`;
  return userId;
}

const post = async (userId: string, path: string, body: unknown) => {
  const { bearer } = await db.tokenFor(userId);
  return db.app().request(path, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${bearer}` },
    body: JSON.stringify(body),
  });
};

const erase = (userId: string, businessId: string, customerId: string) =>
  post(userId, `/v1/customers/${customerId}/erase`, { businessId });

/** A saved customer of the business, with a phone, name and last address. */
async function customerOf(businessId: string, phone: string, name: string, jobCount = 0) {
  const [row] = await db.admin<{ id: string }[]>`
    insert into customers.customers (business_id, phone, name, last_address, job_count)
    values (${businessId}, ${phone}, ${name}, '9 Oak Ave, Austin', ${jobCount})
    returning id`;
  return row?.id as string;
}

async function jobTypeOf(businessId: string) {
  const [type] = await db.admin<{ id: string }[]>`
    select id from jobs.job_types where business_id = ${businessId} order by key limit 1`;
  return type?.id as string;
}

/**
 * A job of the customer in the given status; done jobs carry their money. By default the job's
 * address is the customer's last address, as create job saves it, with notes.
 */
async function jobFor(
  businessId: string,
  ownerId: string,
  customerId: string,
  status: string,
  details: { address: string; notes: string } = {
    address: "9 Oak Ave, Austin",
    notes: "Gate code 4411",
  },
) {
  const id = randomUUID();
  const done = status === "done";
  await db.admin`
    insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, notes, custom_fields,
                           created_by, status,
                           amount_cents, payment_method, paid_to, tech_percent, tech_share_cents,
                           business_share_cents, closed_at, closed_by)
    values (${id}, ${businessId}, ${customerId}, ${await jobTypeOf(businessId)}, ${details.address},
            ${details.notes}, ${db.admin.json({ plate: "7CARLA1" })}, ${ownerId}, ${status}, ${done ? 18000 : null}, ${done ? "cash" : null},
            ${done ? "business" : null}, ${done ? 40 : null}, ${done ? 7200 : null},
            ${done ? 10800 : null}, ${done ? new Date() : null}, ${done ? ownerId : null})`;
  return id;
}

const customerRow = async (customerId: string) => {
  const [row] = await db.admin<
    {
      phone: string | null;
      name: string | null;
      last_address: string | null;
      deleted_at: Date | null;
      job_count: number;
    }[]
  >`select phone, name, last_address, deleted_at, job_count from customers.customers where id = ${customerId}`;
  return row;
};

const searchItems = async (userId: string, body: unknown) => {
  const response = await post(userId, "/v1/jobs/search", body);
  expect(response.status).toBe(200);
  return ((await response.json()) as JobSearchPage).items;
};

describe("POST /v1/customers/{customerId}/erase against the real database", () => {
  it("Given a customer with a phone, name and last address, when the owner erases them, then the row's phone, name and last address are null and the answer has the customer id and an erasedAt time", async () => {
    const a = await ownerWithBusiness("+15125550401");
    const carla = await customerOf(a.businessId, "+15125550481", "Carla Ruiz");

    const response = await erase(a.userId, a.businessId, carla);

    expect(response.status).toBe(200);
    const { customer } = (await response.json()) as {
      customer: { id: string; businessId: string; erasedAt: string };
    };
    expect(customer).toMatchObject({ id: carla, businessId: a.businessId });
    expect(Number.isNaN(Date.parse(customer.erasedAt))).toBe(false);
    expect(await customerRow(carla)).toMatchObject({ phone: null, name: null, last_address: null });
  });

  it("Given an erased customer, when the owner looks up the old phone, then the answer is customer null", async () => {
    const a = await ownerWithBusiness("+15125550402");
    const carla = await customerOf(a.businessId, "+15125550482", "Carla Ruiz");
    expect((await erase(a.userId, a.businessId, carla)).status).toBe(200);

    const response = await lookup(
      (await db.tokenFor(a.userId)).bearer,
      a.businessId,
      "+15125550482",
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ customer: null });
  });

  it("Given an erased customer, when the owner creates a job with the old phone, then a new customer is saved with a job count of 1 and the erased row stays erased", async () => {
    const a = await ownerWithBusiness("+15125550403");
    const carla = await customerOf(a.businessId, "+15125550483", "Carla Ruiz", 2);
    expect((await erase(a.userId, a.businessId, carla)).status).toBe(200);

    const created = await post(a.userId, "/v1/jobs", {
      id: randomUUID(),
      businessId: a.businessId,
      phone: "+15125550483",
      customerName: "Carla Again",
      address: "7 New St, Austin",
      jobTypeId: await jobTypeOf(a.businessId),
    });

    expect(created.status).toBe(201);
    const { customer } = (await created.json()) as {
      customer: { id: string; pastJobCount: number };
    };
    expect(customer.id).not.toBe(carla);
    expect(customer.pastJobCount).toBe(1);
    expect(await customerRow(carla)).toMatchObject({ phone: null, name: null, last_address: null });
    expect((await customerRow(carla))?.deleted_at).not.toBeNull();
  });

  it("Given an erased customer, when the owner erases them again, then the answer is 200 with the first erasedAt and no new audit row is written", async () => {
    const a = await ownerWithBusiness("+15125550404");
    const carla = await customerOf(a.businessId, "+15125550484", "Carla Ruiz");
    const first = await erase(a.userId, a.businessId, carla);
    expect(first.status).toBe(200);
    const firstAt = ((await first.json()) as { customer: { erasedAt: string } }).customer.erasedAt;

    const again = await erase(a.userId, a.businessId, carla);

    expect(again.status).toBe(200);
    expect(((await again.json()) as { customer: { erasedAt: string } }).customer.erasedAt).toBe(
      firstAt,
    );
    const [audit] = await db.admin<{ n: number }[]>`
      select count(*)::int as n from audit.log
       where table_name = 'customers.customers' and action = 'customers.customers.update'
         and row_id = ${carla}`;
    expect(audit?.n).toBe(1);
  });

  it("Given a customer with an open job (new, offered, accepted, on_the_way or arrived), when the owner erases them, then the answer is 409 customer_has_open_job and nothing changes", async () => {
    const a = await ownerWithBusiness("+15125550405");
    const nell = await customerOf(a.businessId, "+15125550485", "Nell New", 1);
    await jobFor(a.businessId, a.userId, nell, "new");
    const before = await customerRow(nell);

    const response = await erase(a.userId, a.businessId, nell);

    expect(response.status).toBe(409);
    expect((await errorOf(response)).code).toBe("customer_has_open_job");
    expect(await customerRow(nell)).toEqual(before);
  });

  it("Given a customer whose jobs are all done or canceled, when the owner erases them, then the erase succeeds", async () => {
    const a = await ownerWithBusiness("+15125550406");
    const dana = await customerOf(a.businessId, "+15125550486", "Dana Ray", 2);
    await jobFor(a.businessId, a.userId, dana, "done");
    await jobFor(a.businessId, a.userId, dana, "canceled");

    const response = await erase(a.userId, a.businessId, dana);

    expect(response.status).toBe(200);
    expect((await customerRow(dana))?.phone).toBeNull();
  });

  it("Given an erased customer with a done job, when the owner lists or searches jobs, then the job still shows with customerName null", async () => {
    const a = await ownerWithBusiness("+15125550407");
    const carla = await customerOf(a.businessId, "+15125550487", "Carla Ruiz", 1);
    const job = await jobFor(a.businessId, a.userId, carla, "done");
    expect((await erase(a.userId, a.businessId, carla)).status).toBe(200);

    const listed = await searchItems(a.userId, { businessId: a.businessId });
    const byCustomer = await searchItems(a.userId, { businessId: a.businessId, customerId: carla });

    expect(listed.find((item) => item.id === job)).toMatchObject({
      customerName: null,
      amountCents: 18000,
    });
    expect(byCustomer.map((item) => item.id)).toEqual([job]);
    expect(byCustomer[0]?.customerName).toBeNull();
  });

  it("Given an erased customer, when searching jobs by the old phone digits or name, then none of their jobs is found through the customer", async () => {
    const a = await ownerWithBusiness("+15125550408");
    const carla = await customerOf(a.businessId, "+15125550488", "Carla Ruiz", 1);
    const job = await jobFor(a.businessId, a.userId, carla, "done");
    const before = await searchItems(a.userId, { businessId: a.businessId, q: "Carla Ruiz" });
    expect((await erase(a.userId, a.businessId, carla)).status).toBe(200);

    const byName = await searchItems(a.userId, { businessId: a.businessId, q: "Carla Ruiz" });
    const byDigits = await searchItems(a.userId, { businessId: a.businessId, q: "5125550488" });

    expect(before.map((item) => item.id)).toEqual([job]);
    expect(byName).toEqual([]);
    expect(byDigits).toEqual([]);
  });

  it("Given an erased customer whose job address was the same as their last address, when the owner searches jobs by that address or by words of the job notes, then none of their jobs is found", async () => {
    const a = await ownerWithBusiness("+15125550421");
    const carla = await customerOf(a.businessId, "+15125550471", "Carla Ruiz", 1);
    const job = await jobFor(a.businessId, a.userId, carla, "done");
    const byAddressBefore = await searchItems(a.userId, {
      businessId: a.businessId,
      q: "9 Oak Ave",
    });
    const byNotesBefore = await searchItems(a.userId, { businessId: a.businessId, q: "Gate code" });
    expect((await erase(a.userId, a.businessId, carla)).status).toBe(200);

    const byAddress = await searchItems(a.userId, { businessId: a.businessId, q: "9 Oak Ave" });
    const byNotes = await searchItems(a.userId, { businessId: a.businessId, q: "Gate code" });

    expect(byAddressBefore.map((item) => item.id)).toEqual([job]);
    expect(byNotesBefore.map((item) => item.id)).toEqual([job]);
    expect(byAddress).toEqual([]);
    expect(byNotes).toEqual([]);
  });

  it("Given an erased customer with a done job, when the owner lists jobs, then the job shows with address erased", async () => {
    const a = await ownerWithBusiness("+15125550422");
    const carla = await customerOf(a.businessId, "+15125550472", "Carla Ruiz", 1);
    const job = await jobFor(a.businessId, a.userId, carla, "done");
    expect((await erase(a.userId, a.businessId, carla)).status).toBe(200);

    const listed = await searchItems(a.userId, { businessId: a.businessId });
    const [row] = await db.admin<
      { address: string; notes: string | null; custom_fields: object }[]
    >`
      select address, notes, custom_fields from jobs.jobs where id = ${job}`;

    expect(listed.find((item) => item.id === job)).toMatchObject({
      address: "erased",
      amountCents: 18000,
    });
    expect(row).toEqual({ address: "erased", notes: null, custom_fields: {} });
  });

  it("Given a customer id that does not exist in the business, when the owner calls erase, then the answer is 404 not_found", async () => {
    const a = await ownerWithBusiness("+15125550409");

    const response = await erase(a.userId, a.businessId, randomUUID());

    expect(response.status).toBe(404);
    expect((await errorOf(response)).code).toBe("not_found");
  });

  it("Given the owner of business B, when they erase a customer of business A, then the answer is 404 not_found and A's customer is unchanged", async () => {
    const a = await ownerWithBusiness("+15125550410");
    const b = await ownerWithBusiness("+15125550411");
    const carla = await customerOf(a.businessId, "+15125550490", "Carla Ruiz");
    const before = await customerRow(carla);

    const inA = await erase(b.userId, a.businessId, carla);
    const inB = await erase(b.userId, b.businessId, carla);

    expect(inA.status).toBe(404);
    expect((await errorOf(inA)).code).toBe("not_found");
    expect(inB.status).toBe(404);
    expect((await errorOf(inB)).code).toBe("not_found");
    expect(await customerRow(carla)).toEqual(before);
  });

  it("Given a tech of the business, when they call erase, then the answer is 403 permission_denied and the customer is unchanged", async () => {
    const a = await ownerWithBusiness("+15125550412");
    const tech = await techOf(a.businessId, "+15125550413");
    const carla = await customerOf(a.businessId, "+15125550492", "Carla Ruiz");
    const before = await customerRow(carla);

    const response = await erase(tech, a.businessId, carla);

    expect(response.status).toBe(403);
    expect((await errorOf(response)).code).toBe("permission_denied");
    expect(await customerRow(carla)).toEqual(before);
  });

  it("Given a tech who closed a job with an Idempotency-Key, when the owner erases the customer and the tech sends the same close with the same key within 24 hours, then the answer is 409 idempotency_key_reused without the old address or notes, and the job stays closed with one ledger move", async () => {
    const a = await ownerWithBusiness("+15125550414");
    const tech = await techOf(a.businessId, "+15125550415");
    const carla = await customerOf(a.businessId, "+15125550494", "Carla Ruiz", 1);
    const jobId = randomUUID();
    await db.admin`
      insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, notes,
                             custom_fields, created_by, status, tech_id)
      values (${jobId}, ${a.businessId}, ${carla}, ${await jobTypeOf(a.businessId)},
              '9 Oak Ave, Austin', 'Gate code 4411', ${db.admin.json({ plate: "7CARLA1" })},
              ${a.userId}, 'arrived', ${tech})`;
    const key = randomUUID();
    const closeJob = async () => {
      const { bearer } = await db.tokenFor(tech);
      return db.app().request(`/v1/jobs/${jobId}/close`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${bearer}`,
          "idempotency-key": key,
        },
        body: JSON.stringify({
          businessId: a.businessId,
          result: "done",
          amountCents: 18000,
          parts: [],
          paymentMethod: "cash",
        }),
      });
    };
    const first = await closeJob();
    expect(first.status, await first.clone().text()).toBe(200);
    // The close already hides the customer from the tech (B433).
    expect(await first.text()).not.toContain("Gate code 4411");
    expect((await erase(a.userId, a.businessId, carla)).status).toBe(200);

    const replay = await closeJob();

    const text = await replay.text();
    expect(replay.status).toBe(409);
    expect((JSON.parse(text) as ApiError).error.code).toBe("idempotency_key_reused");
    expect(text).not.toContain("9 Oak Ave");
    expect(text).not.toContain("Gate code 4411");
    expect(text).not.toContain("7CARLA1");
    const [kept] = await db.admin<{ status: string; moves: number }[]>`
      select j.status,
             (select count(*)::int from ledger.entries e where e.job_id = j.id) as moves
        from jobs.jobs j where j.id = ${jobId}`;
    expect(kept).toEqual({ status: "done", moves: 1 });
  });
});

const errorOf = async (response: Response) => ((await response.json()) as ApiError).error;

// Spec: agent-os/specs/2026-12-15-0157-customer-history (B25). The speed line of v0-acceptance
// (10,000 customers, under 1 second). The scenario rules are in
// supabase/tests/customer_history.sql.
describe("POST /v1/customers/search against the real database", () => {
  it("given 10,000 customers in one business, when the owner searches 4 phone digits or part of a name, then the answer comes in under 1 second", async () => {
    const owner = await ownerWithBusiness("+15125553001");
    // Triggers off for the bulk load only (replica role), as the database owner.
    await db.admin.begin(async (tx) => {
      await tx.unsafe("set local session_replication_role = replica");
      await tx`
        insert into customers.customers (id, business_id, phone, name, last_address, job_count)
        select gen_random_uuid(), ${owner.businessId}, '+1512' || lpad((5550000 + n)::text, 7, '0'),
               'Customer ' || n || ' ' || (array['Lopez', 'Ray', 'Hill', 'Stone'])[1 + n % 4],
               n || ' Main St', 0
          from generate_series(1, 10000) n`;
    });
    await db.admin`analyze customers.customers`;
    const searches = [{ q: "5550" }, { q: "lopez" }];

    for (const body of searches) {
      const started = performance.now();
      const response = await post(owner.userId, "/v1/customers/search", {
        businessId: owner.businessId,
        ...body,
      });
      const took = performance.now() - started;

      expect(response.status).toBe(200);
      expect(((await response.json()) as { total: number }).total).toBeGreaterThan(0);
      expect(took).toBeLessThan(1000);
    }
  }, 120_000);
});

// Spec: agent-os/specs/2026-12-15-0555-web-customers (B105). The list's `lastAddress` and
// `lastJob` on a real database: speed (v0-acceptance) and business isolation. The scenario
// rules are in supabase/tests/customer_history.sql.
type CustomerRow = {
  id: string;
  businessId: string;
  lastAddress: string | null;
  lastJob: { start: string; jobType: string } | null;
};

describe("POST /v1/customers/search last address and last job against the real database", () => {
  it("Given 10,000 customers in one business, when the owner searches 4 phone digits or part of a name, then the answer with `lastAddress` and `lastJob` comes in under 1 second", async () => {
    const owner = await ownerWithBusiness("+15125553101");
    const typeId = await jobTypeOf(owner.businessId);
    // 10,000 customers with two jobs each over 400 days. Triggers off for the bulk load only.
    await db.admin.begin(async (tx) => {
      await tx.unsafe("set local session_replication_role = replica");
      await tx`
        insert into customers.customers (id, business_id, phone, name, last_address, job_count)
        select gen_random_uuid(), ${owner.businessId}, '+1512' || lpad((5550000 + n)::text, 7, '0'),
               'Customer ' || n || ' ' || (array['Lopez', 'Ray', 'Hill', 'Stone'])[1 + n % 4],
               n || ' Main St', 2
          from generate_series(1, 10000) n`;
      await tx`
        insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by,
                               created_at, scheduled_at, status, number, duration_minutes)
        select gen_random_uuid(), ${owner.businessId}, c.id, ${typeId}, c.last_address,
               ${owner.userId}::uuid, now() - make_interval(days => k % 400),
               now() - make_interval(days => k % 400), 'new',
               -- Triggers are off (replica), so the B155 job number and B143 length are set here.
               1000 + row_number() over (), 60
          from customers.customers c, generate_series(1, 2) k
         where c.business_id = ${owner.businessId}`;
    });
    await db.admin`analyze customers.customers`;
    await db.admin`analyze jobs.jobs`;
    const searches = [{ q: "5550" }, { q: "lopez" }];

    for (const body of searches) {
      const started = performance.now();
      const response = await post(owner.userId, "/v1/customers/search", {
        businessId: owner.businessId,
        ...body,
      });
      const took = performance.now() - started;

      const page = (await response.json()) as { items: CustomerRow[]; total: number };
      expect(response.status).toBe(200);
      expect(page.total).toBeGreaterThan(0);
      expect(page.items[0]?.lastAddress).toEqual(expect.stringContaining("Main St"));
      expect(page.items[0]?.lastJob).toEqual({
        start: expect.any(String),
        jobType: expect.any(String),
      });
      expect(took).toBeLessThan(1000);
    }
  }, 120_000);

  it("Given a user of business A, when they list customers with `businessId` A, then no row and no `lastJob` of business B comes back (API)", async () => {
    const a = await ownerWithBusiness("+15125553111");
    const b = await ownerWithBusiness("+15125553112");
    const carla = await customerOf(a.businessId, "+15125553199", "Carla A", 1);
    const bella = await customerOf(b.businessId, "+15125553199", "Bella B", 1);
    await jobFor(a.businessId, a.userId, carla, "new");
    const bJob = await jobFor(b.businessId, b.userId, bella, "new");
    // B's job is the newest anywhere: an A row must still not take it.
    await db.admin`
      update jobs.jobs set scheduled_at = now() + interval '30 days' where id = ${bJob}`;

    const response = await post(a.userId, "/v1/customers/search", { businessId: a.businessId });

    const page = (await response.json()) as { items: CustomerRow[] };
    const [row] = page.items ?? [];
    expect(response.status).toBe(200);
    expect(page.items.map((i) => i.businessId)).toEqual([a.businessId]);
    expect(page.items.map((i) => i.id)).toEqual([carla]);
    expect(row?.lastJob).not.toBeNull();
    expect(Date.parse(row?.lastJob?.start ?? "")).toBeLessThan(Date.now() + 86_400_000);
    expect(JSON.stringify(page)).not.toContain("Bella B");
  });
});

// Spec: agent-os/specs/2026-12-15-1700-customer-email (B124). The email on the card and lookup.
describe("customer email against the real database (B124)", () => {
  const getCard = async (userId: string, businessId: string, customerId: string) => {
    const { bearer } = await db.tokenFor(userId);
    return db.app().request(`/v1/customers/${customerId}?businessId=${businessId}`, {
      headers: { authorization: `Bearer ${bearer}` },
    });
  };
  const saveEmail = (customerId: string, email: string) =>
    db.admin`update customers.customers set email = ${email} where id = ${customerId}`;

  it("Given a customer with a saved email, when the owner opens the customer card (getCustomer), then the answer shows the email", async () => {
    const a = await ownerWithBusiness("+15125551241");
    const dana = await customerOf(a.businessId, "+15125551291", "Dana");
    await saveEmail(dana, "dana@example.com");

    const response = await getCard(a.userId, a.businessId, dana);

    expect(response.status).toBe(200);
    const answer = (await response.json()) as { customer: Record<string, unknown> };
    expect(answer.customer).toMatchObject({ id: dana, email: "dana@example.com" });
  });

  it("Given a customer with no email, when the owner opens the customer card or looks them up by phone, then email is null", async () => {
    const a = await ownerWithBusiness("+15125551242");
    const eve = await customerOf(a.businessId, "+15125551292", "Eve");
    const { bearer } = await db.tokenFor(a.userId);

    const card = await getCard(a.userId, a.businessId, eve);
    const found = await lookup(bearer, a.businessId, "+15125551292");

    expect([card.status, found.status]).toEqual([200, 200]);
    const cardAnswer = (await card.json()) as { customer: Record<string, unknown> };
    const foundAnswer = (await found.json()) as { customer: Record<string, unknown> };
    expect(cardAnswer.customer).toHaveProperty("email", null);
    expect(foundAnswer.customer).toHaveProperty("email", null);
  });

  it("Given a customer with a saved email, when the owner looks them up by phone, then the answer shows the email", async () => {
    const a = await ownerWithBusiness("+15125551243");
    const dana = await customerOf(a.businessId, "+15125551293", "Dana");
    await saveEmail(dana, "dana@example.com");
    const { bearer } = await db.tokenFor(a.userId);

    const response = await lookup(bearer, a.businessId, "+15125551293");

    expect(response.status).toBe(200);
    const answer = (await response.json()) as { customer: Record<string, unknown> };
    expect(answer.customer).toMatchObject({ id: dana, email: "dana@example.com" });
  });

  it("Given business A's customer with an email, when a user of business B looks up or opens that customer, then they get 404 and no email", async () => {
    const a = await ownerWithBusiness("+15125551244");
    const b = await ownerWithBusiness("+15125551245");
    const dana = await customerOf(a.businessId, "+15125551294", "Dana");
    await saveEmail(dana, "dana@example.com");
    const { bearer } = await db.tokenFor(b.userId);

    const found = await lookup(bearer, a.businessId, "+15125551294");
    const card = await getCard(b.userId, a.businessId, dana);

    expect([found.status, card.status]).toEqual([404, 404]);
    expect(await found.text()).not.toContain("dana@example.com");
    expect(await card.text()).not.toContain("dana@example.com");
  });
});

// Spec: agent-os/specs/2026-12-23-0651-calendar-customers (B502). The card and the customers list
// answer the same money and last job. Which jobs count is in supabase/tests/customer_history.sql.
describe("GET /v1/customers/{customerId} money, last job and since when (B502)", () => {
  const getCard = async (userId: string, businessId: string, customerId: string) => {
    const { bearer } = await db.tokenFor(userId);
    return db.app().request(`/v1/customers/${customerId}?businessId=${businessId}`, {
      headers: { authorization: `Bearer ${bearer}` },
    });
  };
  const listedOf = async (userId: string, businessId: string, customerId: string) => {
    const response = await post(userId, "/v1/customers/search", { businessId });
    expect(response.status).toBe(200);
    const { items } = (await response.json()) as CustomerSearchPage;
    return items.find((item) => item.id === customerId);
  };

  it("Given a customer with done jobs, when they are read, then `spentCents`, `lastJob` and `createdAt` match the customers list", async () => {
    const a = await ownerWithBusiness("+15125555021");
    const carla = await customerOf(a.businessId, "+15125555091", "Carla Ruiz", 3);
    await jobFor(a.businessId, a.userId, carla, "done");
    await jobFor(a.businessId, a.userId, carla, "done");
    await jobFor(a.businessId, a.userId, carla, "canceled");
    const since = new Date("2026-03-05T16:00:00.000Z");
    await db.admin`update customers.customers set created_at = ${since} where id = ${carla}`;

    const response = await getCard(a.userId, a.businessId, carla);

    expect(response.status).toBe(200);
    const { customer } = (await response.json()) as { customer: CustomerCard };
    const listed = await listedOf(a.userId, a.businessId, carla);
    expect(listed).toMatchObject({ spentCents: 36000, lastJob: { jobType: expect.any(String) } });
    expect(customer).toMatchObject({
      spentCents: listed?.spentCents,
      lastJob: listed?.lastJob,
      createdAt: since.toISOString(),
    });
  });

  it("Given a customer with no job, when they are read, then `spentCents` is 0 and `lastJob` is null, as in the customers list", async () => {
    const a = await ownerWithBusiness("+15125555022");
    const eve = await customerOf(a.businessId, "+15125555092", "Eve");

    const response = await getCard(a.userId, a.businessId, eve);

    expect(response.status).toBe(200);
    const { customer } = (await response.json()) as { customer: CustomerCard };
    const listed = await listedOf(a.userId, a.businessId, eve);
    expect(listed).toMatchObject({ spentCents: 0, lastJob: null });
    expect(customer).toMatchObject({ spentCents: 0, lastJob: null });
  });

  it("Given a tech, or an owner or tech of another business, when they read a customer, then they are refused and no money shows", async () => {
    const a = await ownerWithBusiness("+15125555023");
    const b = await ownerWithBusiness("+15125555024");
    const ownTech = await techOf(a.businessId, "+15125555025");
    const otherTech = await techOf(b.businessId, "+15125555026");
    const carla = await customerOf(a.businessId, "+15125555093", "Carla Ruiz", 1);
    await jobFor(a.businessId, a.userId, carla, "done");

    const answers = [
      await getCard(ownTech, a.businessId, carla),
      await getCard(b.userId, a.businessId, carla),
      await getCard(b.userId, b.businessId, carla),
      await getCard(otherTech, a.businessId, carla),
    ];

    // The other tech holds customer.view nowhere, so the gate refuses before the business is looked at.
    expect(answers.map((answer) => answer.status)).toEqual([403, 404, 404, 403]);
    const texts = await Promise.all(answers.map((answer) => answer.text()));
    expect(texts.join()).not.toMatch(/spentCents|Carla|createdAt/);
  });
});

// Spec: agent-os/specs/2026-12-25-2000-customer-email-added-by (B596). Who counts is in
// supabase/tests/customer_email_added_by.sql.
describe("who added a customer's email (B596)", () => {
  it('Given Dani closed a job with an email, when Olive opens the customer, then `emailAddedBy` is `{ name: "Dani Reyes" }`', async () => {
    const olive = await ownerWithBusiness("+15125555961");
    const dani = await techOf(olive.businessId, "+15125555962", "Dani Reyes");
    const carla = await customerOf(olive.businessId, "+15125555991", "Carla", 1);
    const job = randomUUID();
    await db.admin`
      insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, status, tech_id)
      values (${job}, ${olive.businessId}, ${carla}, ${await jobTypeOf(olive.businessId)},
              '9 Oak Ave, Austin', ${olive.userId}, 'arrived', ${dani})`;
    const closed = await db.app().request(`/v1/jobs/${job}/close`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${(await db.tokenFor(dani)).bearer}`,
        "idempotency-key": randomUUID(),
      },
      body: JSON.stringify({
        businessId: olive.businessId,
        result: "done",
        amountCents: 18000,
        parts: [],
        paymentMethod: "cash",
        customerEmail: "typed@example.com",
      }),
    });
    expect(closed.status, await closed.clone().text()).toBe(200);
    const { bearer } = await db.tokenFor(olive.userId);

    const response = await db
      .app()
      .request(`/v1/customers/${carla}?businessId=${olive.businessId}`, {
        headers: { authorization: `Bearer ${bearer}` },
      });

    expect(response.status).toBe(200);
    const { customer } = (await response.json()) as { customer: CustomerCard };
    expect(customer.email).toBe("typed@example.com");
    expect(customer.emailAddedBy).toEqual({ name: "Dani Reyes" });
  });

  // Spec: agent-os/specs/2026-12-26-1500-job-panel-refused (B699)
  it("Given Olga's email and Olga turned off, when Olive opens the customer (`getCustomer`), then `emailAddedBy` is null", async () => {
    const olive = await ownerWithBusiness("+15125555963");
    const olga = await officeOf(olive.businessId, "+15125555964");
    const created = await post(olga, "/v1/jobs", {
      id: randomUUID(),
      businessId: olive.businessId,
      phone: "+15125555992",
      customerName: "Carla",
      customerEmail: "typed@example.com",
      address: "9 Oak Ave, Austin",
      jobTypeId: await jobTypeOf(olive.businessId),
    });
    expect(created.status, await created.clone().text()).toBe(201);
    const made = (await created.json()) as { customer: { id: string } };
    await db.admin`update identity.memberships set active = false where user_id = ${olga}`;
    const { bearer } = await db.tokenFor(olive.userId);

    const response = await db
      .app()
      .request(`/v1/customers/${made.customer.id}?businessId=${olive.businessId}`, {
        headers: { authorization: `Bearer ${bearer}` },
      });

    expect(response.status).toBe(200);
    const { customer } = (await response.json()) as { customer: CustomerCard };
    expect(customer.email).toBe("typed@example.com");
    expect(customer.emailAddedBy).toBeNull();
  });
});

// Spec: agent-os/specs/2026-12-24-0910-customers-last-served (B580). Who stands where is also in
// supabase/tests/customer_history.sql.
describe("POST /v1/customers/search by last job against the real database", () => {
  type Page = { items: { id: string }[]; total: number; nextCursor: string | null };

  const pageOf = async (userId: string, body: unknown) => {
    const response = await post(userId, "/v1/customers/search", body);
    expect(response.status).toBe(200);
    return (await response.json()) as Page;
  };
  const savedAt = (customerId: string, at: string) =>
    db.admin`update customers.customers set created_at = ${at}::text::timestamptz where id = ${customerId}`;
  const startsAt = (jobId: string, at: string) =>
    db.admin`update jobs.jobs set scheduled_at = ${at}::text::timestamptz where id = ${jobId}`;
  const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();

  it("Given Ana saved first with a job today, and Ben saved last with a job last week, when the list is asked by last job, then Ana comes before Ben; with no `order`, Ben comes first, as today", async () => {
    const a = await ownerWithBusiness("+15125553301");
    const ana = await customerOf(a.businessId, "+15125553381", "Ana", 1);
    const ben = await customerOf(a.businessId, "+15125553382", "Ben", 1);
    await savedAt(ana, daysAgo(30));
    await savedAt(ben, daysAgo(20));
    await startsAt(await jobFor(a.businessId, a.userId, ana, "new"), daysAgo(0));
    await startsAt(await jobFor(a.businessId, a.userId, ben, "new"), daysAgo(7));

    const byLastJob = await pageOf(a.userId, { businessId: a.businessId, order: "last_job" });
    const asToday = await pageOf(a.userId, { businessId: a.businessId });

    expect(byLastJob.items.map((i) => i.id)).toEqual([ana, ben]);
    expect(asToday.items.map((i) => i.id)).toEqual([ben, ana]);
  });

  it("Given 5 customers, two with a last job at the same microsecond, when read 2 at a time by last job, then each comes once, in order, and every page has the same `total`", async () => {
    const a = await ownerWithBusiness("+15125553302");
    // The last job starts, to the microsecond. Saved in the same order, so today's order is the reverse.
    const starts = [
      "2026-03-05T10:00:00.000000Z",
      "2026-03-03T10:00:00.123456Z",
      "2026-03-03T10:00:00.123456Z",
      "2026-03-03T10:00:00.123455Z",
      "2026-03-01T10:00:00.000000Z",
    ];
    const ids: string[] = [];
    for (const [n, start] of starts.entries()) {
      const id = await customerOf(a.businessId, `+1512555339${n}`, `Customer ${n}`, 1);
      await savedAt(id, `2026-01-0${n + 1}T10:00:00Z`);
      await startsAt(await jobFor(a.businessId, a.userId, id, "new"), start);
      ids.push(id);
    }
    const [first, tieA, tieB, fourth, fifth] = ids as [string, string, string, string, string];
    const [higher, lower] = [tieA, tieB].sort().reverse() as [string, string];

    const pages: Page[] = [];
    let cursor: string | null = null;
    do {
      const page: Page = await pageOf(a.userId, {
        businessId: a.businessId,
        order: "last_job",
        limit: 2,
        ...(cursor && { cursor }),
      });
      pages.push(page);
      cursor = page.nextCursor;
    } while (cursor && pages.length < 6);

    expect(pages.flatMap((page) => page.items.map((i) => i.id))).toEqual([
      first,
      higher,
      lower,
      fourth,
      fifth,
    ]);
    expect(pages.map((page) => page.total)).toEqual([5, 5, 5]);
  });

  it("Given 10,000 customers with two jobs each, when the owner asks by last job, with no search, by 4 phone digits and by part of a name, then each answer comes in under 1 second", async () => {
    const owner = await ownerWithBusiness("+15125553303");
    const typeId = await jobTypeOf(owner.businessId);
    // Customer 4 (a Lopez) has the lowest id and the only job ahead of now: first by last job only.
    const booked = "00000000-0000-4000-8000-000000000004";
    await db.admin.begin(async (tx) => {
      await tx.unsafe("set local session_replication_role = replica");
      await tx`
        insert into customers.customers (id, business_id, phone, name, last_address, job_count)
        select case when n = 4 then ${booked}::uuid else gen_random_uuid() end, ${owner.businessId},
               '+1512' || lpad((5550000 + n)::text, 7, '0'),
               'Customer ' || n || ' ' || (array['Lopez', 'Ray', 'Hill', 'Stone'])[1 + n % 4],
               n || ' Main St', 2
          from generate_series(1, 10000) n`;
      await tx`
        insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by,
                               created_at, scheduled_at, status, number, duration_minutes)
        select gen_random_uuid(), ${owner.businessId}, c.id, ${typeId}, c.last_address,
               ${owner.userId}::uuid, now() - make_interval(days => 1 + k),
               case when c.id = ${booked}::uuid then now() + make_interval(days => k)
                    else now() - make_interval(days => 1 + k) end,
               'new', 1000 + row_number() over (), 60
          from customers.customers c, generate_series(1, 2) k
         where c.business_id = ${owner.businessId}`;
    });
    await db.admin`analyze customers.customers`;
    await db.admin`analyze jobs.jobs`;

    for (const search of [{}, { q: "5550" }, { q: "lopez" }]) {
      const started = performance.now();
      const page = await pageOf(owner.userId, {
        businessId: owner.businessId,
        order: "last_job",
        ...search,
      });
      const took = performance.now() - started;

      expect(page.items[0]?.id).toBe(booked);
      expect(took).toBeLessThan(1000);
    }
  }, 120_000);
});

// Spec: agent-os/specs/2026-12-26-0900-tax-on-top/b738.md (B738).
describe("what a customer spent, with tax", () => {
  it("W8. Given a taxed done job, when customers are listed and read, then `spentCents` counts the tax in both", async () => {
    const a = await ownerWithBusiness("+15125550738");
    const carla = await customerOf(a.businessId, "+15125550739", "Carla Ruiz", 1);
    await db.admin`
      insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, status,
                             amount_cents, payment_method, paid_to, tech_percent, tech_share_cents,
                             business_share_cents, tax_basis_points, tax_cents, tech_shares_tax,
                             closed_at, closed_by)
      values (${randomUUID()}, ${a.businessId}, ${carla}, ${await jobTypeOf(a.businessId)},
              '9 Oak Ave, Austin', ${a.userId}, 'done', 10000, 'cash', 'business', 40, 4000, 6000,
              800, 800, false, now(), ${a.userId})`;
    const { bearer } = await db.tokenFor(a.userId);

    const listed = await post(a.userId, "/v1/customers/search", { businessId: a.businessId });
    const read = await db.app().request(`/v1/customers/${carla}?businessId=${a.businessId}`, {
      headers: { authorization: `Bearer ${bearer}` },
    });

    expect([listed.status, read.status]).toEqual([200, 200]);
    const { items } = (await listed.json()) as CustomerSearchPage;
    const { customer } = (await read.json()) as { customer: CustomerCard };
    expect(items.map((one) => one.spentCents)).toEqual([10_800]);
    expect(customer.spentCents).toBe(10_800);
  });
});
