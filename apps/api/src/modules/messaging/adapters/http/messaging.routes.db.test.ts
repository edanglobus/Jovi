// Spec: agent-os/specs/2026-12-14-2350-quiet-hours (acceptance "API", "Permissions"), B75.
import { randomUUID } from "node:crypto";
import type { ApiError, ListedNotification } from "@jovi/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startTestDb, type TestDb } from "../../../../platform/testing";

let db: TestDb;

beforeAll(async () => {
  db = await startTestDb();
}, 60_000);

afterAll(async () => {
  await db?.stop();
});

let phoneCount = 0;
const nextPhone = () => `+1512555${String(7500 + phoneCount++).padStart(4, "0")}`;

const send = (
  app: ReturnType<TestDb["app"]>,
  bearer: string,
  method: string,
  path: string,
  body?: unknown,
) =>
  app.request(path, {
    method,
    headers: { "content-type": "application/json", authorization: `Bearer ${bearer}` },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

/** An owner with a new business on Los Angeles time. */
async function owner() {
  const userId = await db.signUp(nextPhone());
  const app = db.app();
  const businessId = randomUUID();
  const first = await db.tokenFor(userId);
  const created = await send(app, first.bearer, "POST", "/v1/businesses", {
    id: businessId,
    name: "Key Pro",
    timeZone: "America/Los_Angeles",
    tradePack: "locksmith",
  });
  expect(created.status).toBe(201);
  const { bearer } = await db.tokenFor(userId);
  return { userId, businessId, bearer, app };
}

const errorOf = async (response: Response) => ((await response.clone().json()) as ApiError).error;

describe("quiet hours against the real database", () => {
  it("given a member with no quiet hours, when they get them, then 200 with quietHours null", async () => {
    const olive = await owner();

    const response = await send(
      olive.app,
      olive.bearer,
      "GET",
      `/v1/quiet-hours?businessId=${olive.businessId}`,
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ quietHours: null });
  });

  it('given a member, when they put { start: "22:00", end: "07:00" }, then 200 with the same; putting null answers null', async () => {
    const olive = await owner();
    const put = (quietHours: unknown) =>
      send(olive.app, olive.bearer, "PUT", "/v1/quiet-hours", {
        businessId: olive.businessId,
        quietHours,
      });

    const set = await put({ start: "22:00", end: "07:00" });
    const read = await send(
      olive.app,
      olive.bearer,
      "GET",
      `/v1/quiet-hours?businessId=${olive.businessId}`,
    );
    const cleared = await put(null);

    expect(set.status).toBe(200);
    expect(await set.json()).toEqual({ quietHours: { start: "22:00", end: "07:00" } });
    expect(await read.json()).toEqual({ quietHours: { start: "22:00", end: "07:00" } });
    expect(cleared.status).toBe(200);
    expect(await cleared.json()).toEqual({ quietHours: null });
  });

  it("given a person of business A, when they set quiet hours, then nothing changes for business B", async () => {
    const olive = await owner();
    const bob = await owner();

    const read = await send(
      olive.app,
      olive.bearer,
      "GET",
      `/v1/quiet-hours?businessId=${bob.businessId}`,
    );
    const change = await send(olive.app, olive.bearer, "PUT", "/v1/quiet-hours", {
      businessId: bob.businessId,
      quietHours: { start: "22:00", end: "07:00" },
    });

    expect([read.status, change.status]).toEqual([404, 404]);
    for (const answer of [read, change]) {
      expect(await errorOf(answer)).toMatchObject({ code: "not_found", message: "Not found" });
    }
    const saved = await db.admin`
      select count(*)::int as n from messaging.quiet_hours where business_id = ${bob.businessId}`;
    expect(saved[0]?.n).toBe(0);
  });
});

// Spec: agent-os/specs/2026-12-26-0900-tax-on-top/b721.md (B721).
describe("closed notice against the real database", () => {
  it("R8. Given a closed notice, then it has the tax with `balance.view_all`, and neither amount nor tax without it", async () => {
    const olive = await owner();
    const { businessId } = olive;
    // Hal sees every job and no money.
    const halId = await db.signUp(nextPhone());
    const roleId = randomUUID();
    await db.admin`
      insert into identity.roles (id, business_id, key, name)
      values (${roleId}, ${businessId}, 'dispatcher', 'Dispatcher')`;
    await db.admin`
      insert into identity.role_permissions (business_id, role_id, permission_key)
      values (${businessId}, ${roleId}, 'job.view_all')`;
    await db.admin`
      insert into identity.memberships (business_id, user_id, role_id)
      values (${businessId}, ${halId}, ${roleId})`;
    const [customerId, jobId] = [randomUUID(), randomUUID()];
    await db.admin.begin(async (tx) => {
      await tx`set local session_replication_role = replica`;
      await tx`
        insert into customers.customers (id, business_id, phone, name, job_count)
        values (${customerId}, ${businessId}, ${nextPhone()}, 'Carla', 1)`;
      await tx`
        insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, status,
                               closed_at, amount_cents, tax_basis_points, tax_cents, payment_method,
                               paid_to, tech_percent, tech_share_cents, business_share_cents, number,
                               duration_minutes)
        select ${jobId}, ${businessId}, ${customerId}, id, '1 Main St', ${olive.userId}, 'done',
               now(), 10000, 800, 800, 'cash', 'business', 0, 0, 10000, 1042, 60
          from jobs.job_types where business_id = ${businessId} order by sort limit 1`;
      await tx`
        insert into messaging.notifications (business_id, user_id, category, job_id)
        select ${businessId}, u, 'job_closed', ${jobId}
          from unnest(${[olive.userId, halId]}::uuid[]) u`;
    });
    const noticeOf = async (bearer: string) => {
      const response = await send(
        olive.app,
        bearer,
        "GET",
        `/v1/notifications?businessId=${businessId}`,
      );
      expect(response.status).toBe(200);
      const page = (await response.json()) as { items: ListedNotification[] };
      return page.items.find((item) => item.jobId === jobId);
    };

    const asOwner = await noticeOf(olive.bearer);
    const asHal = await noticeOf((await db.tokenFor(halId)).bearer);

    expect(asOwner).toMatchObject({ jobNumber: 1042, amountCents: 10_000, taxCents: 800 });
    expect(asHal).toMatchObject({ jobNumber: 1042, amountCents: null, taxCents: null });
  });
});
