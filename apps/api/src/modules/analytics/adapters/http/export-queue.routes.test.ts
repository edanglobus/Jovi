// B173 acceptance, API side with fakes: POST /v1/exports/jobs/queue and GET /v1/exports/{exportId}
// through createApp. The database is a small fake that plays jobs.search_jobs (the count),
// analytics.start_jobs_export and analytics.read_export; supabase/tests/large_export.sql proves
// the real functions, and export-queue.routes.db.test.ts runs the routes on a real Postgres.
// Spec: agent-os/specs/2026-12-20-1910-large-export-queue
//
// Doors the builder must match:
// - the queue route counts the list as the caller through the jobs module's searchJobs (the
//   statement holds `jobs.search_jobs(`), then calls, in one `db.asCaller` as the caller, a
//   statement holding `analytics.start_jobs_export(` with $1 businessId, $2 export id, $3 the
//   filters (json text or object; the body without `id`), $4 the job count. It answers one row
//   whose first column (any name) is jsonb: `{ outcome: "started", export: Row }`,
//   `{ outcome: "taken" }` or `{ outcome: "too_many" }`
// - the get route calls, as the caller, a statement holding `analytics.read_export(` with
//   $1 businessId, $2 export id, answering `{ outcome: "not_found" }` or `{ outcome: "ok",
//   export: Row }`. Row is the stored row: { id, business_id, requested_by, kind, state
//   ('building' | 'ready' | 'failed'), jobs, created_at, ready_at, storage_path }. The API derives
//   `expired` (ready_at + EXPORT_KEEP_DAYS passed) and `failed` (still building
//   EXPORT_GIVE_UP_MINUTES after created_at) itself, so a raw row is enough here
// - the link is signed with `createApp({ storage })` (FileStorage.signRead), bucket `exports`,
//   path `<business_id>/<export_id>.xlsx`, the caller's own token, EXPORT_LINK_SECONDS
import {
  type ApiError,
  EXPORT_GIVE_UP_MINUTES,
  EXPORT_KEEP_DAYS,
  EXPORT_LINK_SECONDS,
  EXPORT_MAX_JOBS,
  type ExportWithLink,
  type JobsExport,
  type SavedExport,
} from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { createApp } from "../../../../app";
import { createFakeSpreadsheetWriter } from "../../../../integrations/spreadsheet";
import { createFakeFileStorage } from "../../../../integrations/storage";
import { createFakeDb } from "../../../../platform/db";
import type { Caller } from "../../../../platform/http";
import { createLogger } from "../../../../platform/logger";
import { createFakeErrorReporter } from "../../../../platform/monitoring";

const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const MIKE = "0193b6a0-7c00-7000-8000-0000000000a1";
const DINA = "0193b6a0-7c00-7000-8000-0000000000a2";
const BOB = "0193b6a0-7c00-7000-8000-0000000000b0";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const OTHER_BUSINESS = "0193b6a0-7c00-7000-8000-00000000000b";
const EXPORT = "0193b6a0-7c00-7000-8000-0000000000e1";
const CUSTOMER = "0193b6a0-7c00-7000-8000-0000000000d1";
const PHONE = "+15125550123";
const jobId = (n: number) => `0193b6a0-7c00-7000-8000-${String(n).padStart(12, "1")}`;

const callers: Record<string, Caller> = {
  olive: { userId: OLIVE, businesses: { [BUSINESS]: ["export.run", "job.view_all"] } },
  // A dispatcher given export.run in A: may export, but reads only their own exports.
  dina: { userId: DINA, businesses: { [BUSINESS]: ["export.run", "job.view_all"] } },
  mike: { userId: MIKE, businesses: { [BUSINESS]: ["job.accept"] } },
  bob: { userId: BOB, businesses: { [OTHER_BUSINESS]: ["export.run", "job.view_all"] } },
  // Olive after export.run was taken away from her role.
  oliveLost: { userId: OLIVE, businesses: { [BUSINESS]: ["job.view_all"] } },
};

const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();
const DAY_MINUTES = 24 * 60;

type Row = Record<string, unknown>;
const exportRow = (more: Row = {}): Row => ({
  id: EXPORT,
  business_id: BUSINESS,
  requested_by: OLIVE,
  kind: "jobs",
  state: "building",
  jobs: 3000,
  created_at: ago(5),
  ready_at: null,
  storage_path: null,
  ...more,
});
const readyRow = (readyMinutesAgo: number) =>
  exportRow({
    state: "ready",
    created_at: ago(readyMinutesAgo + 3),
    ready_at: ago(readyMinutesAgo),
    storage_path: `${BUSINESS}/${EXPORT}.xlsx`,
  });

const job = (n: number) => ({
  id: jobId(n),
  business_id: BUSINESS,
  number: 1000 + n,
  status: "done",
  urgent: false,
  job_type: { name: "Car lockout", icon: "car" },
  customer_id: CUSTOMER,
  customer_name: `Customer ${n}`,
  address: `${n} Ross Ave`,
  tech_id: MIKE,
  tech_name: "Mike",
  start: "2026-11-20T10:00:00.000000+00:00",
  closed_at: "2026-11-20T21:00:00+00:00",
  amount_cents: 5000,
  payment_method: "cash",
  unpaid_invoice: null,
  quoted_price_cents: null,
  tax_basis_points: null,
  notes: null,
});

type Options = {
  /** Jobs the filters match (the list's totals). */
  jobs?: number;
  start?: unknown;
  /** read_export's answer for the person who queued the export (Olive). */
  stored?: Row | null;
};

function setup(options: Options = {}) {
  const jobs = options.jobs ?? 3000;
  const rows = Array.from({ length: jobs }, (_, i) => job(i + 1));
  type Answer = (params: readonly unknown[]) => unknown[];
  // One stored row for every call, as the database keeps it (the same id answers the same row).
  const started = options.start ?? { outcome: "started", export: exportRow({ jobs }) };
  const startExport: Answer = () => [{ answer: started, start_jobs_export: started }];
  const readExport: Answer = (params) => {
    // Only the requester reads it, and only in its business.
    const caller = db.calls.at(-1)?.userId;
    const stored = options.stored === undefined ? exportRow() : options.stored;
    const mine = stored !== null && caller === stored.requested_by && params[0] === BUSINESS;
    const answer = mine ? { outcome: "ok", export: stored } : { outcome: "not_found" };
    return [{ answer, read_export: answer }];
  };
  const searchJobs: Answer = (params) => {
    const after = params[12] === null ? 0 : rows.findIndex((r) => r.id === params[12]) + 1;
    const items = rows.slice(after, after + Number(params[13]));
    const totals = [{ business_id: BUSINESS, jobs, amount_cents: jobs * 5000, unpaid_cents: 0 }];
    return [{ answer: { items, totals } }];
  };
  const answers: [string, Answer][] = [
    ["start_jobs_export", startExport],
    ["read_export", readExport],
    ["record_jobs_export", () => [{ record_jobs_export: jobId(999) }]],
    ["business_time_zone", () => [{ time_zone: "America/Chicago" }]],
    ["jobs.search_jobs(", searchJobs],
  ];
  const db = createFakeDb(
    (text, params) => answers.find(([name]) => text.includes(name))?.[1](params) ?? [],
  );
  const spreadsheet = createFakeSpreadsheetWriter();
  const storage = createFakeFileStorage();
  const app = createApp({
    logger: createLogger("fatal"),
    errorReporter: createFakeErrorReporter(),
    verifyToken: async (token) => {
      const found = callers[token];
      if (!found) throw new Error("unknown test token");
      return found;
    },
    db,
    spreadsheet,
    storage,
  });
  const post = (path: string, body: unknown, token: string) =>
    app.request(path, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    });
  const queue = (body: Row = {}, token = "olive") =>
    post("/v1/exports/jobs/queue", { id: EXPORT, businessId: BUSINESS, ...body }, token);
  const exportNow = (body: Row = {}, token = "olive") => post("/v1/exports/jobs", body, token);
  const get = (token = "olive", businessId = BUSINESS, exportId = EXPORT) =>
    app.request(`/v1/exports/${exportId}?businessId=${businessId}`, {
      headers: { authorization: `Bearer ${token}` },
    });
  const startCalls = () => db.calls.filter((c) => c.text.includes("start_jobs_export"));
  const readCalls = () => db.calls.filter((c) => c.text.includes("read_export"));
  const queued = () =>
    db.calls.filter((c) => /start_jobs_export|platform\.enqueue|analytics\.exports/.test(c.text));
  return { queue, exportNow, get, db, spreadsheet, storage, startCalls, readCalls, queued };
}

const errorOf = async (response: Response) => ((await response.json()) as ApiError).error;
const filtersOf = (param: unknown) => (typeof param === "string" ? JSON.parse(param) : param);

describe("small exports stay instant", () => {
  it("LE5. Given 1,500 matching jobs, when the owner calls `exportJobs`, then the answer is the 200 file as before and nothing is queued", async () => {
    const { exportNow, queued } = setup({ jobs: 1500 });

    const response = await exportNow({ businessId: BUSINESS });

    expect(response.status).toBe(200);
    const answer = (await response.json()) as JobsExport;
    expect(answer.jobs).toBe(1500);
    expect(answer.fileBase64.length).toBeGreaterThan(0);
    expect(queued()).toEqual([]);
  });

  // B304 replaces B173's LE6 (3,000 still instant): above EXPORT_INSTANT_MAX_JOBS the instant
  // export answers 422 now that phone (B302) and web (B303) queue big lists.
  // Spec: agent-os/specs/2026-12-21-0230-instant-export-limit
  it("LE6 (B304). Given 3,000 matching jobs, when the owner calls `exportJobs`, then the answer is 422 `export_too_large` and nothing is queued", async () => {
    const { exportNow, queued, spreadsheet } = setup({ jobs: 3000 });

    const response = await exportNow({ businessId: BUSINESS });

    expect(response.status).toBe(422);
    expect((await errorOf(response)).code).toBe("export_too_large");
    expect(spreadsheet.built).toHaveLength(0);
    expect(queued()).toEqual([]);
  });
});

describe("POST /v1/exports/jobs/queue", () => {
  it("LE7. Given 3,000 matching jobs in business A, when the owner queues an export, then the answer is 202 with state `building` and jobs 3,000 (one start_jobs_export as the owner, no file built in the request)", async () => {
    const { queue, startCalls, spreadsheet } = setup({ jobs: 3000 });

    const response = await queue({ statuses: ["done"] });

    expect(response.status).toBe(202);
    const { export: saved } = (await response.json()) as { export: SavedExport };
    expect(saved).toMatchObject({
      id: EXPORT,
      businessId: BUSINESS,
      state: "building",
      jobs: 3000,
      readyAt: null,
      expiresAt: null,
    });
    expect(startCalls()).toHaveLength(1);
    const [call] = startCalls();
    expect(call?.userId).toBe(OLIVE);
    expect(call?.params.slice(0, 2)).toEqual([BUSINESS, EXPORT]);
    expect(filtersOf(call?.params[2])).toMatchObject({
      businessId: BUSINESS,
      statuses: ["done"],
    });
    expect(call?.params[3]).toBe(3000);
    expect(spreadsheet.built).toHaveLength(0);
  });

  it("LE8. Given an export id already queued with the same body, when the owner sends it again, then the answer is the same 202", async () => {
    const { queue } = setup();

    const first = await queue({ statuses: ["done"] });
    const again = await queue({ statuses: ["done"] });

    expect([first.status, again.status]).toEqual([202, 202]);
    expect(await again.json()).toEqual(await first.json());
  });

  it("LE9. Given an export id already queued, when it is sent with other filters or by another person, then the answer is 409 `export_id_taken`", async () => {
    const { queue } = setup({ start: { outcome: "taken" } });

    const response = await queue({ statuses: ["canceled"] }, "dina");

    expect(response.status).toBe(409);
    expect((await errorOf(response)).code).toBe("export_id_taken");
  });

  it("LE10. Given more than `EXPORT_MAX_JOBS` matching jobs, when the owner queues an export, then the answer is 422 `export_too_large` and nothing is saved or queued", async () => {
    const { queue, queued, spreadsheet } = setup({ jobs: EXPORT_MAX_JOBS + 1 });

    const response = await queue();

    expect(response.status).toBe(422);
    expect((await errorOf(response)).code).toBe("export_too_large");
    expect(queued()).toEqual([]);
    expect(spreadsheet.built).toHaveLength(0);
  });

  it("LE11. Given the owner has 3 exports `building` in business A, when they queue a fourth, then the answer is 429 `too_many_exports`", async () => {
    const { queue } = setup({ start: { outcome: "too_many" } });

    const response = await queue();

    expect(response.status).toBe(429);
    expect((await errorOf(response)).code).toBe("too_many_exports");
  });

  it("LE12. Given a search text filter with a phone number, when an export is queued, then the phone goes only to the list count and the saved filters, and the API adds no queue item of its own", async () => {
    const { queue, db } = setup();

    const response = await queue({ q: PHONE });

    expect(response.status).toBe(202);
    const holding = db.calls.filter((c) => JSON.stringify(c.params).includes("5125550123"));
    expect(holding.length).toBeGreaterThan(0);
    for (const call of holding) {
      expect(call.text).toMatch(/jobs\.search_jobs\(|analytics\.start_jobs_export\(/);
    }
    expect(db.calls.filter((c) => c.text.includes("platform.enqueue"))).toEqual([]);
  });
});

// Spec: agent-os/specs/2026-12-21-0230-instant-export-limit (B304)
describe("queued export keeps EXPORT_MAX_JOBS (B304)", () => {
  it("IL5. Given 2,480 matching jobs in one business, when the owner queues the export, then the answer is 202 `building` (queue limit stays `EXPORT_MAX_JOBS`)", async () => {
    const { queue, startCalls } = setup({ jobs: 2480 });

    const response = await queue();

    expect(response.status).toBe(202);
    const { export: saved } = (await response.json()) as { export: SavedExport };
    expect(saved).toMatchObject({ state: "building", jobs: 2480 });
    expect(startCalls().map((c) => c.params[3])).toEqual([2480]);
  });
});

describe("GET /v1/exports/{exportId}", () => {
  it("LE25. Given a ready export, when the requester gets it, then the answer has state `ready`, `expiresAt` 7 days after `readyAt`, and a read link of 300 seconds signed with the caller's token", async () => {
    const stored = readyRow(30);
    const { get, storage, readCalls } = setup({ stored });

    const response = await get();

    expect(response.status).toBe(200);
    const answer = (await response.json()) as ExportWithLink;
    expect(answer.export.state).toBe("ready");
    expect(answer.export.readyAt).toBe(stored.ready_at);
    const readyAt = Date.parse(String(stored.ready_at));
    expect(Date.parse(String(answer.export.expiresAt))).toBe(
      readyAt + EXPORT_KEEP_DAYS * DAY_MINUTES * 60_000,
    );
    expect(storage.calls).toEqual([
      {
        op: "signRead",
        bucket: "exports",
        path: `${BUSINESS}/${EXPORT}.xlsx`,
        accessToken: "olive",
        seconds: EXPORT_LINK_SECONDS,
      },
    ]);
    expect(answer.link?.url).toMatch(/^https:\/\/storage\.fake\.invalid\//);
    expect(readCalls().map((c) => [c.userId, ...c.params.slice(0, 2)])).toEqual([
      [OLIVE, BUSINESS, EXPORT],
    ]);
  });

  it("LE26. Given a building export, when the requester gets it, then state is `building` and link is null", async () => {
    const { get, storage } = setup({ stored: exportRow({ created_at: ago(10) }) });

    const response = await get();

    expect(response.status).toBe(200);
    const answer = (await response.json()) as ExportWithLink;
    expect([answer.export.state, answer.link, answer.export.expiresAt]).toEqual([
      "building",
      null,
      null,
    ]);
    expect(storage.calls).toEqual([]);
  });

  it("LE27. Given an export still `building` 60 minutes after it was queued, when the requester gets it, then state is `failed` and link is null", async () => {
    const { get, storage } = setup({
      stored: exportRow({ created_at: ago(EXPORT_GIVE_UP_MINUTES + 1) }),
    });

    const response = await get();

    expect(response.status).toBe(200);
    const answer = (await response.json()) as ExportWithLink;
    expect([answer.export.state, answer.link]).toEqual(["failed", null]);
    expect(storage.calls).toEqual([]);
  });

  it("LE28. Given an export ready more than 7 days ago, when the requester gets it, then state is `expired` and link is null", async () => {
    const { get, storage } = setup({ stored: readyRow(EXPORT_KEEP_DAYS * DAY_MINUTES + 1) });

    const response = await get();

    expect(response.status).toBe(200);
    const answer = (await response.json()) as ExportWithLink;
    expect([answer.export.state, answer.link]).toEqual(["expired", null]);
    expect(storage.calls).toEqual([]);
  });

  it("LE29. Given storage refuses the sign, when the requester gets a ready export, then the answer is 404; given storage is down, then 503 `storage_unavailable`", async () => {
    const { get, storage } = setup({ stored: readyRow(30) });

    storage.fail = "refused";
    const refused = await get();
    storage.fail = "unavailable";
    const down = await get();

    expect(refused.status).toBe(404);
    expect((await errorOf(refused)).code).toBe("not_found");
    expect(down.status).toBe(503);
    expect((await errorOf(down)).code).toBe("storage_unavailable");
  });
});

describe("large export permissions", () => {
  it("LE30. Given a tech (no `export.run`), when they queue or get an export, then they get 403", async () => {
    const { queue, get, startCalls, readCalls } = setup();

    const queued = await queue({}, "mike");
    const read = await get("mike");

    expect(queued.status).toBe(403);
    expect((await errorOf(queued)).code).toBe("permission_denied");
    expect(read.status).toBe(403);
    expect((await errorOf(read)).code).toBe("permission_denied");
    expect([...startCalls(), ...readCalls()]).toEqual([]);
  });

  it("LE31. Given the owner of business A, when they queue with businessId B, then they get 404 (not a member)", async () => {
    const { queue, db } = setup();

    const response = await queue({ businessId: OTHER_BUSINESS });
    const callsBefore = [...db.calls];
    const own = await queue({ businessId: BUSINESS });

    expect(response.status).toBe(404);
    expect((await errorOf(response)).code).toBe("not_found");
    expect(callsBefore).toEqual([]);
    expect(own.status).toBe(202);
  });

  it("LE32. Given owner A's export, when another export.run holder of A gets it, then they get 404 (only the requester)", async () => {
    const { get, storage } = setup({ stored: readyRow(30) });

    const response = await get("dina");
    const requester = await get("olive");

    expect(requester.status).toBe(200);
    expect(response.status).toBe(404);
    expect((await errorOf(response)).code).toBe("not_found");
    expect(storage.calls.map((c) => ("accessToken" in c ? c.accessToken : null))).toEqual([
      "olive",
    ]);
  });

  it("LE33. Given owner A's export, when an owner of business B gets it with businessId B or A, then they get 404", async () => {
    const { get, storage } = setup({ stored: readyRow(30) });

    const own = await get("bob", OTHER_BUSINESS);
    const foreign = await get("bob", BUSINESS);
    const requester = await get("olive");

    expect([own.status, foreign.status, requester.status]).toEqual([404, 404, 200]);
    expect((await errorOf(own)).code).toBe("not_found");
    expect((await errorOf(foreign)).code).toBe("not_found");
    expect(storage.calls.map((c) => ("accessToken" in c ? c.accessToken : null))).toEqual([
      "olive",
    ]);
  });

  it("LE35. Given the requester lost `export.run`, when they get the export, then they get 403", async () => {
    const { get, storage, readCalls } = setup({ stored: readyRow(30) });

    const response = await get("oliveLost");

    expect(response.status).toBe(403);
    expect((await errorOf(response)).code).toBe("permission_denied");
    expect(readCalls()).toEqual([]);
    expect(storage.calls).toEqual([]);
  });
});
