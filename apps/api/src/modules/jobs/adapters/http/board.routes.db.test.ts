// Spec: agent-os/specs/2026-12-22-1807-today-api (B375). The owner's Today on a real database,
// through the route. The rules at their exact minutes are in supabase/tests/today_api.sql.
import { randomUUID } from "node:crypto";
import { type ApiError, type Board, UNPAID_NEW_DAYS } from "@jovi/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startTestDb, type TestDb } from "../../../../platform/testing";

let db: TestDb;

beforeAll(async () => {
  db = await startTestDb();
}, 120_000);

afterAll(async () => {
  await db?.stop();
});

const call = async (userId: string, path: string, body?: unknown) =>
  db.app().request(path, {
    method: body ? "POST" : "GET",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${(await db.tokenFor(userId)).bearer}`,
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });

/** One accepted job that started `minutesAgo`, written as it stands (triggers off). */
async function addAcceptedJob(businessId: string, owner: string, tech: string, minutesAgo: number) {
  const id = randomUUID();
  await db.admin.begin(async (tx) => {
    await tx.unsafe("set local session_replication_role = replica");
    await tx`
      with customer as (
        insert into customers.customers (business_id, phone, name, job_count)
        values (${businessId}, '+15558880375', 'James Carter', 1) returning id)
      insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by,
                             scheduled_at, status, tech_id, number, duration_minutes)
      select ${id}, ${businessId}, customer.id,
             (select id from jobs.job_types where business_id = ${businessId} limit 1), '1 Main St',
             ${owner}, now() - make_interval(mins => ${minutesAgo}), 'accepted', ${tech}, 2001, 60
        from customer`;
  });
  return id;
}

describe("GET /v1/board: Today", () => {
  it("Given a real database, when an owner reads `GET /v1/board`, then the new fields come with the old ones", async () => {
    const owner = await db.signUp("+15553750101");
    const tech = await db.signUp("+15553750102");
    const businessId = randomUUID();
    const created = await call(owner, "/v1/businesses", {
      id: businessId,
      name: "Key Pro",
      timeZone: "America/Chicago",
      tradePack: "locksmith",
    });
    expect(created.status).toBe(201);
    await db.admin`update identity.users set name = 'Mike' where id = ${tech}`;
    await db.admin`
      insert into identity.memberships (business_id, user_id, role_id)
      select ${businessId}, ${tech}, id from identity.roles
       where business_id = ${businessId} and key = 'technician'`;
    const late = await addAcceptedJob(businessId, owner, tech, 41);
    await db.admin`
      insert into ledger.entries (business_id, tech_id, job_id, kind, cents)
      values (${businessId}, ${tech}, ${late}, 'job', -31000)`;
    // Today is the settle-up day.
    await db.admin`
      update identity.businesses
         set settle_up_weekday = extract(dow from now() at time zone time_zone)
       where id = ${businessId}`;

    const response = await call(owner, `/v1/board?businessId=${businessId}`);

    expect(response.status).toBe(200);
    const board = (await response.json()) as Board;
    expect(board.openNow.map((job) => job.id)).toEqual([late]);
    expect(board.settleUpOn).toBe(board.day);
    expect(board.totals.techsOweCents).toBe(31000);
    // The late job has no price yet (B897).
    expect(board.totals.leftCents).toBe(0);
    expect(board.needsYouCount).toBe(2);
    expect(board.needsYou).toEqual([
      expect.objectContaining({
        reason: "late",
        job: expect.objectContaining({ id: late, customerName: "James Carter", techName: "Mike" }),
        techPhone: "+15553750102",
      }),
      {
        reason: "balance",
        techId: tech,
        techName: "Mike",
        balanceCents: -31000,
        jobs: 1,
        settledAt: null,
      },
    ]);
    expect(board.techs).toContainEqual(
      expect.objectContaining({ id: tech, name: "Mike", phone: "+15553750102", available: true }),
    );
  });
});

// Spec: agent-os/specs/2026-12-24-0935-unpaid-needs-you (B590). Day edges, versions and job statuses are in
// supabase/tests/unpaid_waiting.sql; the days here come from the constant, so the two can't drift.
describe("GET /v1/board: unpaid invoices", () => {
  const WAITING = UNPAID_NEW_DAYS + 1;
  let phones = 0;
  const newPhone = () => `+1555590${String(++phones).padStart(4, "0")}`;

  interface Shop {
    businessId: string;
    owner: string;
  }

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

  /** A member of the business with only these actions. */
  async function join({ businessId }: Shop, actions: string[]) {
    const id = await db.signUp(newPhone());
    const role = randomUUID();
    await db.admin`
      insert into identity.roles (id, business_id, key, name)
      values (${role}, ${businessId}, ${actions.join("_").replaceAll(".", "_")}, 'Helper')`;
    await db.admin`
      insert into identity.role_permissions (business_id, role_id, permission_key)
      select ${businessId}, ${role}, k from unnest(${actions}::text[]) k`;
    await db.admin`
      insert into identity.memberships (business_id, user_id, role_id)
      values (${businessId}, ${id}, ${role})`;
    return id;
  }

  /** A done job with an invoice of $95.00 and $7.84 tax, sent this many business days ago. */
  async function addInvoice({ businessId, owner }: Shop, sentDaysAgo: number) {
    const [job, invoice] = [randomUUID(), randomUUID()];
    await db.admin.begin(async (tx) => {
      await tx.unsafe("set local session_replication_role = replica");
      await tx`
        with customer as (
          insert into customers.customers (business_id, phone, name, job_count)
          values (${businessId}, ${newPhone()}, 'Grace Kim', 1) returning id)
        insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, created_at,
                               scheduled_at, status, status_changed_at, closed_at, closed_by, amount_cents,
                               payment_method, paid_to, tech_percent, tech_share_cents,
                               business_share_cents, number, duration_minutes)
        select ${job}, ${businessId}, customer.id,
               (select id from jobs.job_types where business_id = ${businessId} limit 1), '7 Cedar Ct',
               ${owner}, now() - interval '30 days', now() - interval '29 days', 'done',
               now() - interval '29 days', now() - interval '29 days', ${owner}, 9500,
               'cash', 'business', 0, 0, 9500, (select count(*) + 3001 from jobs.jobs), 60
          from customer`;
      await tx`
        insert into documents.invoices (id, business_id, job_id, number, version, status, tax_basis_points,
                                        subtotal_cents, tax_cents, total_cents, created_by, sent_at,
                                        business_name, sent_to)
        select ${invoice}, ${businessId}, ${job}, (select count(*) + 1001 from documents.invoices), 1,
               'sent', 825, 9500, 784, 10284, ${owner},
               ((now() at time zone b.time_zone)::date - ${sentDaysAgo}::integer)::timestamp
                 at time zone b.time_zone,
               'Key Pro', 'grace@example.com'
          from identity.businesses b where b.id = ${businessId}`;
    });
    return invoice;
  }

  const bearerOf = async (userId: string) => (await db.tokenFor(userId)).bearer;
  const ask = (bearer: string, businessId: string) =>
    db.app().request(`/v1/board?businessId=${businessId}`, {
      headers: { authorization: `Bearer ${bearer}` },
    });
  async function readBoard({ businessId, owner }: Shop, userId = owner) {
    const response = await ask(await bearerOf(userId), businessId);
    expect(response.status, await response.clone().text()).toBe(200);
    return (await response.json()) as Board;
  }
  async function onInvoice({ businessId, owner }: Shop, id: string, action: string, more = {}) {
    const response = await db.app().request(`/v1/invoices/${id}/${action}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${await bearerOf(owner)}`,
        "idempotency-key": randomUUID(),
      },
      body: JSON.stringify({ businessId, ...more }),
    });
    expect(response.status, await response.clone().text()).toBe(200);
  }

  it("Given a done job whose invoice was sent 8 days ago, when the board is read, then `unpaid` is 1 invoice and its total with tax", async () => {
    const shop = await newShop();
    await addInvoice(shop, WAITING);

    const board = await readBoard(shop);

    expect(board.unpaid).toEqual({ invoices: 1, totalCents: 10_284 });
  });

  it("Given an invoice sent `UNPAID_NEW_DAYS` days ago or today, then `unpaid` is null", async () => {
    const shop = await newShop();
    await addInvoice(shop, UNPAID_NEW_DAYS);
    await addInvoice(shop, 0);

    const board = await readBoard(shop);

    expect(board.unpaid).toBeNull();
  });

  it("Given a waiting invoice is marked paid, then it leaves `unpaid`; after Undo paid it is back", async () => {
    const shop = await newShop();
    const invoice = await addInvoice(shop, WAITING);

    await onInvoice(shop, invoice, "pay", { paymentMethod: "check" });
    const paid = await readBoard(shop);
    await onInvoice(shop, invoice, "undo-paid");
    const undone = await readBoard(shop);

    expect(paid.unpaid).toBeNull();
    expect(undone.unpaid).toEqual({ invoices: 1, totalCents: 10_284 });
  });

  it("Given a waiting invoice, then `needsYou`, `needsYouCount`, `techs` and `totals` are as without it", async () => {
    const shop = await newShop();
    const tech = await join(shop, ["job.accept", "job.update_status"]);
    await addAcceptedJob(shop.businessId, shop.owner, tech, 41);
    const { unpaid: _none, ...before } = await readBoard(shop);
    await addInvoice(shop, WAITING);

    const { unpaid, ...after } = await readBoard(shop);

    expect(before.needsYouCount).toBe(1);
    expect(before.techs.map((one) => one.id)).toContain(tech);
    expect(after).toEqual(before);
    expect(unpaid).toEqual({ invoices: 1, totalCents: 10_284 });
  });

  // Spec: agent-os/specs/2026-12-28-1400-servlex-look (B923)
  it("Given a job closed today with an invoice that waits, then its row says where, how it was paid and that it is not paid yet; after Mark paid it is, and without `job.close` nobody is told", async () => {
    const shop = await newShop();
    const invoice = await addInvoice(shop, 0);
    await db.admin.begin(async (tx) => {
      await tx.unsafe("set local session_replication_role = replica");
      await tx`update jobs.jobs set closed_at = now() where business_id = ${shop.businessId}`;
    });
    const helper = await join(shop, ["job.view_all"]);

    const [owed] = (await readBoard(shop)).closed;
    const [seen] = (await readBoard(shop, helper)).closed;
    await onInvoice(shop, invoice, "pay", { paymentMethod: "check" });
    const [paid] = (await readBoard(shop)).closed;

    expect(owed).toMatchObject({
      address: "7 Cedar Ct",
      quotedPriceCents: null,
      minutes: 60,
      paymentMethod: "cash",
      isUnpaid: true,
    });
    expect(seen).toMatchObject({ address: null, customerName: null });
    expect(seen).not.toHaveProperty("isUnpaid");
    expect(paid?.isUnpaid).toBe(false);
  });

  it("Given `job.view_all` without `job.close`, then `unpaid` is null and the rest of the board is there", async () => {
    const shop = await newShop();
    await addInvoice(shop, WAITING);
    const tech = await join(shop, ["job.accept"]);
    const late = await addAcceptedJob(shop.businessId, shop.owner, tech, 41);
    const helper = await join(shop, ["job.view_all"]);

    const board = await readBoard(shop, helper);

    expect(board.unpaid).toBeNull();
    expect(board.openNow.map((job) => job.id)).toEqual([late]);
    expect(board.needsYouCount).toBe(1);
  });

  it("Given a caller who lost `job.close` after the token was issued, then `unpaid` is null", async () => {
    const shop = await newShop();
    await addInvoice(shop, WAITING);
    const bearer = await bearerOf(shop.owner);
    await db.admin`
      delete from identity.role_permissions
       where business_id = ${shop.businessId} and permission_key = 'job.close'`;

    const response = await ask(bearer, shop.businessId);

    expect(response.status).toBe(200);
    expect(((await response.json()) as Board).unpaid).toBeNull();
  });

  it("Given a tech, when they read the board, then the answer is 403 `permission_denied`", async () => {
    const shop = await newShop();
    await addInvoice(shop, WAITING);
    const tech = await join(shop, ["job.accept", "job.update_status", "job.close"]);

    const response = await ask(await bearerOf(tech), shop.businessId);

    expect(response.status).toBe(403);
    expect(((await response.json()) as ApiError).error.code).toBe("permission_denied");
  });

  it("Given waiting invoices in business B, when the owner of A reads A's board, then `unpaid` is null; B's board is 404 `not_found`", async () => {
    const [a, b] = [await newShop(), await newShop()];
    await addInvoice(b, WAITING);

    const own = await readBoard(a);
    const other = await ask(await bearerOf(a.owner), b.businessId);

    expect(own.unpaid).toBeNull();
    expect(other.status).toBe(404);
    expect(((await other.json()) as ApiError).error.code).toBe("not_found");
  });
});

// Spec: agent-os/specs/2026-12-26-0900-tax-on-top/b738.md (B738).
describe("GET /v1/board: tax", () => {
  it("W7. Given a taxed job done today, when `getBoard` is called, then the job has `taxCents` and `revenueCents` counts it", async () => {
    const owner = await db.signUp("+15553750738");
    const businessId = randomUUID();
    const created = await call(owner, "/v1/businesses", {
      id: businessId,
      name: "Key Pro",
      timeZone: "America/Chicago",
      tradePack: "locksmith",
    });
    expect(created.status).toBe(201);
    const job = randomUUID();
    await db.admin.begin(async (tx) => {
      await tx.unsafe("set local session_replication_role = replica");
      await tx`
        with customer as (
          insert into customers.customers (business_id, phone, name, job_count)
          values (${businessId}, '+15558880738', 'Grace Kim', 1) returning id)
        insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by,
                               status, closed_at, closed_by, amount_cents, payment_method, paid_to,
                               tech_percent, tech_share_cents, business_share_cents,
                               tax_basis_points, tax_cents, tech_shares_tax, number, duration_minutes)
        select ${job}, ${businessId}, customer.id,
               (select id from jobs.job_types where business_id = ${businessId} limit 1), '7 Cedar Ct',
               ${owner}, 'done', now(), ${owner}, 10000, 'cash', 'business', 0, 0, 10000,
               800, 800, false, 4001, 60
          from customer`;
    });

    const response = await call(owner, `/v1/board?businessId=${businessId}`);

    expect(response.status).toBe(200);
    const board = (await response.json()) as Board;
    expect(board.closed).toEqual([
      expect.objectContaining({ id: job, amountCents: 10_000, taxCents: 800 }),
    ]);
    expect(board.revenueCents).toBe(10_800);
  });
});
