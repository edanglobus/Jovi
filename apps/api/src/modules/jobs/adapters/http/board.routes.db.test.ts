// Spec: agent-os/specs/2026-12-22-1807-today-api (B375). The owner's Today on a real database,
// through the route. The rules at their exact minutes are in supabase/tests/today_api.sql.
import { randomUUID } from "node:crypto";
import type { Board } from "@jovi/shared";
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
