// B173 acceptance on a real Postgres (`pnpm test:db`) as a login copy of jovi_api: queue a large
// job-list export, run the queue worker, read the notice and the export. Storage is the fake (it
// signs and keeps puts); the scenario rules are in supabase/tests/large_export.sql.
// Spec: agent-os/specs/2026-12-20-1910-large-export-queue
//
// Doors the builder must match: `db.app({ storage, storageWriter })` (createApp's StorageWriter
// dep), the fake's `put` kept as `{ op: "put", bucket, path, ... }` in `calls`.
import { randomUUID } from "node:crypto";
import type { ApiError, ExportWithLink, ListedNotification, SavedExport } from "@jovi/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFakeFileStorage } from "../../../../integrations/storage";
import { startTestDb, type TestDb } from "../../../../platform/testing";

let db: TestDb;

beforeAll(async () => {
  db = await startTestDb();
}, 120_000);

afterAll(async () => {
  await db?.stop();
});

type App = ReturnType<TestDb["app"]>;

const send = (app: App, bearer: string, method: string, path: string, body?: unknown) =>
  app.request(path, {
    method,
    headers: {
      authorization: `Bearer ${bearer}`,
      ...(body === undefined ? {} : { "content-type": "application/json" }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

const codeOf = async (response: Response) =>
  ((await response.clone().json()) as ApiError).error.code;

/** An owner and their business, made through the API; the token is taken after it exists. */
async function owner(app: App, phone: string) {
  const userId = await db.signUp(phone);
  const businessId = randomUUID();
  const created = await send(app, (await db.tokenFor(userId)).bearer, "POST", "/v1/businesses", {
    id: businessId,
    name: `Locks ${phone}`,
    timeZone: "America/Chicago",
    tradePack: "locksmith",
  });
  expect(created.status, await created.clone().text()).toBe(201);
  return { userId, businessId, bearer: (await db.tokenFor(userId)).bearer };
}

/** `count` done cash jobs of the business, loaded as the database owner with triggers off. */
async function doneJobs(businessId: string, ownerId: string, count: number) {
  const [type] = await db.admin<{ id: string }[]>`
    select id from jobs.job_types where business_id = ${businessId} limit 1`;
  await db.admin.begin(async (tx) => {
    await tx.unsafe("set local session_replication_role = replica");
    await tx`
      insert into customers.customers (id, business_id, phone, name, last_address, job_count)
      select gen_random_uuid(), ${businessId}, '+1512' || lpad((7770000 + n)::text, 7, '0'),
             'Customer ' || n, n || ' Main St', 1
        from generate_series(1, ${count}) n`;
    await tx`
      insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by,
                             created_at, scheduled_at, status, amount_cents, payment_method,
                             paid_to, tech_percent, tech_share_cents, business_share_cents,
                             closed_at, closed_by, number, duration_minutes)
      select gen_random_uuid(), ${businessId}, c.id, ${type?.id ?? null}, c.last_address,
             ${ownerId}::uuid, now() - interval '2 days', now() - interval '2 days', 'done',
             10000, 'cash', 'business', 0, 0, 10000, now() - interval '2 days', ${ownerId}::uuid,
             200000 + c.k, 60
        from (select row_number() over () as k, id, last_address from customers.customers
               where business_id = ${businessId}) c`;
  });
}

const PHONE_FILTER = "+15127770001";

describe("large exports on the queue against the real database", () => {
  let app: App;
  let storage: ReturnType<typeof createFakeFileStorage>;
  let a: Awaited<ReturnType<typeof owner>>;
  let b: Awaited<ReturnType<typeof owner>>;
  const first = randomUUID();
  const withPhone = randomUUID();
  const body = (id: string, more: Record<string, unknown> = {}) => ({
    id,
    businessId: a.businessId,
    statuses: ["done"],
    ...more,
  });

  beforeAll(async () => {
    storage = createFakeFileStorage();
    app = db.app({ storage, storageWriter: storage } as Parameters<TestDb["app"]>[0]);
    a = await owner(app, "+15125571001");
    b = await owner(app, "+15125571002");
    await doneJobs(a.businessId, a.userId, 3000);
  }, 120_000);

  const itemsOf = (exportId: string) =>
    db.admin<{ payload: unknown; requested_by: string }[]>`
      select payload, requested_by from platform.queue
       where kind = 'analytics.export_jobs' and payload ->> 'exportId' = ${exportId}`;
  const rowsOf = async (exportId: string) => {
    const [row] = await db.admin<{ n: number }[]>`
      select count(*)::int as n from pg_class where oid = to_regclass('analytics.exports')`;
    if (!row?.n) return null;
    return db.admin.unsafe("select * from analytics.exports where id = $1", [exportId]);
  };

  it("LE7. Given 3,000 matching jobs in business A, when the owner queues an export, then the answer is 202 with state `building` and jobs 3,000, one `analytics.exports` row and one `analytics.export_jobs` queue item whose payload is only the exportId", async () => {
    const response = await send(app, a.bearer, "POST", "/v1/exports/jobs/queue", body(first));

    expect(response.status, await response.clone().text()).toBe(202);
    const { export: saved } = (await response.json()) as { export: SavedExport };
    expect(saved).toMatchObject({
      id: first,
      businessId: a.businessId,
      state: "building",
      jobs: 3000,
    });
    expect(await rowsOf(first)).toHaveLength(1);
    expect(await itemsOf(first)).toEqual([
      { payload: { exportId: first }, requested_by: a.userId },
    ]);
  });

  it("LE8. Given an export id already queued with the same body, when the owner sends it again, then the answer is the same 202 and no second row or queue item is made", async () => {
    const again = await send(app, a.bearer, "POST", "/v1/exports/jobs/queue", body(first));

    expect(again.status, await again.clone().text()).toBe(202);
    expect(((await again.json()) as { export: SavedExport }).export.id).toBe(first);
    expect(await rowsOf(first)).toHaveLength(1);
    expect(await itemsOf(first)).toHaveLength(1);
  });

  it("LE9. Given an export id already queued, when it is sent with other filters or by another person, then the answer is 409 `export_id_taken`", async () => {
    const otherFilters = await send(
      app,
      a.bearer,
      "POST",
      "/v1/exports/jobs/queue",
      body(first, { statuses: ["canceled"] }),
    );
    const otherPerson = await send(app, b.bearer, "POST", "/v1/exports/jobs/queue", {
      id: first,
      businessId: b.businessId,
      statuses: ["done"],
    });

    expect([otherFilters.status, otherPerson.status]).toEqual([409, 409]);
    expect(await codeOf(otherFilters)).toBe("export_id_taken");
    expect(await codeOf(otherPerson)).toBe("export_id_taken");
  });

  it("LE12. Given a search text filter with a phone number, when an export is queued, then the queue item's payload holds no filter value", async () => {
    const response = await send(
      app,
      a.bearer,
      "POST",
      "/v1/exports/jobs/queue",
      body(withPhone, { q: PHONE_FILTER }),
    );

    expect(response.status, await response.clone().text()).toBe(202);
    const items = await itemsOf(withPhone);
    expect(items.map((i) => i.payload)).toEqual([{ exportId: withPhone }]);
    expect(JSON.stringify(items)).not.toContain("5127770001");
  });

  it("LE31. Given the owner of business A, when they queue with businessId B, then they get 404 (not a member)", async () => {
    const response = await send(app, a.bearer, "POST", "/v1/exports/jobs/queue", {
      id: randomUUID(),
      businessId: b.businessId,
    });

    expect(response.status).toBe(404);
    expect(await codeOf(response)).toBe("not_found");
    // The route itself answers (not the app's "No such route").
    expect(((await response.clone().json()) as ApiError).error.message).not.toBe("No such route");
  });

  it("LE13, LE15, LE20, LE25. Given a queued export, when the worker runs it, then the file is put at `<business_id>/<export_id>.xlsx`, the row is `ready` with its size and no filters, the requester gets one `export_ready` notice with its exportId, and getExport answers `ready` with a 300 second link", async () => {
    await app.queue.runDue();

    const puts = storage.calls.filter((c) => (c.op as string) === "put") as unknown as {
      bucket: string;
      path: string;
    }[];
    expect(puts.filter((p) => p.path === `${a.businessId}/${first}.xlsx`)).toHaveLength(1);
    expect(puts.every((p) => p.bucket === "exports")).toBe(true);
    const [row] = (await rowsOf(first)) ?? [];
    expect(row).toMatchObject({ state: "ready", filters: null });
    expect(Number(row?.size_bytes)).toBeGreaterThan(0);

    const list = await send(app, a.bearer, "GET", `/v1/notifications?businessId=${a.businessId}`);
    expect(list.status).toBe(200);
    const { items } = (await list.json()) as {
      items: (ListedNotification & { exportId?: string | null })[];
    };
    expect(
      items.filter((n) => (n.category as string) === "export_ready" && n.exportId === first),
    ).toHaveLength(1);
    const others = await send(app, b.bearer, "GET", "/v1/notifications");
    const otherItems = ((await others.json()) as { items: ListedNotification[] }).items;
    expect(otherItems.filter((n) => (n.category as string) === "export_ready")).toEqual([]);

    const read = await send(
      app,
      a.bearer,
      "GET",
      `/v1/exports/${first}?businessId=${a.businessId}`,
    );
    expect(read.status, await read.clone().text()).toBe(200);
    const answer = (await read.json()) as ExportWithLink;
    expect(answer.export.state).toBe("ready");
    expect(answer.link).not.toBeNull();
    expect(storage.calls.at(-1)).toMatchObject({
      op: "signRead",
      bucket: "exports",
      path: `${a.businessId}/${first}.xlsx`,
      accessToken: a.bearer,
      seconds: 300,
    });
  });

  it("LE39. Given Storage is down on the first try, when the queue retries the item, then the export is `ready` with one `export.run` audit row and one notice", async () => {
    const retried = randomUUID();
    const queued = await send(app, a.bearer, "POST", "/v1/exports/jobs/queue", body(retried));
    expect(queued.status, await queued.clone().text()).toBe(202);

    storage.fail = "unavailable";
    await app.queue.runDue();
    storage.fail = undefined;
    const [waiting] = (await rowsOf(retried)) ?? [];
    expect(waiting).toMatchObject({ state: "building" });
    // The retry is due now instead of after its back-off.
    await db.admin`
      update platform.queue set run_at = now()
       where kind = 'analytics.export_jobs' and payload ->> 'exportId' = ${retried}`;
    await app.queue.runDue();

    const [row] = (await rowsOf(retried)) ?? [];
    expect(row).toMatchObject({ state: "ready" });
    const audits = await db.admin<{ actor_user_id: string; after: unknown }[]>`
      select actor_user_id, after from audit.log
       where row_id = ${retried} and action = 'export.run'`;
    expect(audits).toEqual([{ actor_user_id: a.userId, after: { jobs: 3000 } }]);
    const [notices] = await db.admin<{ n: number }[]>`
      select count(*)::int as n from messaging.notifications where export_id = ${retried}`;
    expect(notices?.n).toBe(1);
  });

  it("LE33. Given owner A's export, when an owner of business B gets it with businessId B or A, then they get 404", async () => {
    const withB = await send(
      app,
      b.bearer,
      "GET",
      `/v1/exports/${first}?businessId=${b.businessId}`,
    );
    const withA = await send(
      app,
      b.bearer,
      "GET",
      `/v1/exports/${first}?businessId=${a.businessId}`,
    );
    const requester = await send(
      app,
      a.bearer,
      "GET",
      `/v1/exports/${first}?businessId=${a.businessId}`,
    );

    expect([withB.status, withA.status, requester.status]).toEqual([404, 404, 200]);
    expect(await codeOf(withB)).toBe("not_found");
    expect(await codeOf(withA)).toBe("not_found");
  });
});
