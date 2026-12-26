// B173 acceptance "Build the file (queue handler)", API side with fakes: the queue worker of
// createApp claims an 'analytics.export_jobs' item and runs the analytics handler, which builds
// the same workbook as exportJobs as the requester, saves it with the StorageWriter port and marks
// the row ready. The database is a fake that answers like supabase/tests/large_export.sql.
// Spec: agent-os/specs/2026-12-20-1910-large-export-queue
//
// Doors the builder must match:
// - `createApp({ storageWriter })`: a StorageWriter, `put({ bucket, path, bytes, mimeType,
//   signal })`; the fake from integrations/storage (createFakeFileStorage) gains `put` and records
//   `{ op: "put", bucket, path, ... }`, and `fail` acts out Storage being down. The application
//   layer may not import integrations (boundaries), so this file uses small fakes of the same
//   shape (fakeSheets, fakeStorage below); storage.test.ts tests the real fake
// - the handler reads the row with a statement holding `analytics.export_to_build(` ($1 business,
//   $2 export) in `db.asSystem`, answering `{ outcome: "not_found" }` or `{ outcome: "ok", state,
//   requested_by, filters, jobs }` (filters as saved: the queue body without `id`)
// - the list and time zones run in `db.asCaller` as requested_by, exactly as exportJobs does
//   (same statements); the audit row is `audit.record_queued_jobs_export($1 business, $2 export,
//   $3 jobs)`, also as requested_by, keyed on the export so a retry keeps one row (LE39)
// - then `analytics.finish_export(` ($1 business, $2 export, $3 size in bytes) in `db.asSystem`;
//   when the list grew past EXPORT_MAX_JOBS, `analytics.fail_export(` ($1 business, $2 export)
import {
  EXPORT_INSTANT_MAX_JOBS,
  EXPORT_MAX_JOBS,
  type JobsExport,
  XLSX_MIME_TYPE,
} from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { createApp } from "../../../app";
import { createFakeDb } from "../../../platform/db";
import type { Caller } from "../../../platform/http";
import type { LogFields, Logger } from "../../../platform/logger";
import { createFakeErrorReporter } from "../../../platform/monitoring";
import type { SheetPort } from "./ports";

const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const MIKE = "0193b6a0-7c00-7000-8000-0000000000a1";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const EXPORT = "0193b6a0-7c00-7000-8000-0000000000e1";
const QUEUE_ITEM = "0193b6a0-7c00-7000-8000-0000000000f3";
const CUSTOMER = "0193b6a0-7c00-7000-8000-0000000000d1";
const PHONE = "+15125550123";
const PATH = `${BUSINESS}/${EXPORT}.xlsx`;
const jobId = (n: number) => `0193b6a0-7c00-7000-8000-${String(n).padStart(12, "1")}`;

const callers: Record<string, Caller> = {
  olive: { userId: OLIVE, businesses: { [BUSINESS]: ["export.run", "job.view_all"] } },
};

/** The filters saved on the row (the queue body without its id). */
const FILTERS = { businessId: BUSINESS, statuses: ["done", "canceled"], q: PHONE };

const job = (n: number) => ({
  id: jobId(n),
  business_id: BUSINESS,
  number: 1000 + n,
  status: n % 7 === 0 ? "canceled" : "done",
  urgent: false,
  job_type: { name: "Car lockout", icon: "car" },
  customer_id: CUSTOMER,
  customer_name: `Customer ${n}`,
  address: `${n} Ross Ave`,
  tech_id: MIKE,
  tech_name: "Mike",
  start: `2026-11-20T${String(20 - (n % 20)).padStart(2, "0")}:00:00.000000+00:00`,
  closed_at: "2026-11-20T21:00:00+00:00",
  amount_cents: n % 7 === 0 ? null : 5000 + n,
  payment_method: n % 7 === 0 ? null : "cash",
  unpaid_invoice: null,
  quoted_price_cents: null,
  tax_basis_points: null,
  notes: null,
});

/** An 'analytics.export_jobs' row as platform.claim_queue answers it. */
const exportItem = {
  id: QUEUE_ITEM,
  business_id: BUSINESS,
  kind: "analytics.export_jobs",
  payload: { exportId: EXPORT },
  tries: 1,
  state: "waiting",
  requested_by: OLIVE,
  run_at: "2026-12-20T19:30:00.000Z",
};

/** Shaped like integrations/spreadsheet's fake: keeps each workbook it was asked to write. */
function fakeSheets() {
  type Workbook = Parameters<SheetPort["write"]>[0];
  const built: Workbook[] = [];
  return {
    built,
    async write(workbook: Workbook) {
      built.push(structuredClone(workbook));
      return new TextEncoder().encode(`fake workbook ${built.length}`);
    },
  };
}

/** Shaped like integrations/storage's fake: every call in `calls`, `fail` acts out Storage down. */
function fakeStorage() {
  const storage = {
    calls: [] as ({ op: string } & Record<string, unknown>)[],
    fail: undefined as "refused" | "unavailable" | undefined,
    failIfSet(step: string) {
      if (storage.fail) throw new Error(`Storage ${step} ${storage.fail}`);
    },
    async put(input: Record<string, unknown>) {
      storage.calls.push({ op: "put", ...input });
      storage.failIfSet("put");
    },
    async signUpload(input: { bucket: string; path: string; accessToken: string }) {
      storage.calls.push({ op: "signUpload", ...input });
      storage.failIfSet("sign_upload");
      return { url: "https://storage.fake.invalid/upload", expiresAt: new Date().toISOString() };
    },
    async signRead(input: { bucket: string; path: string; accessToken: string; seconds: number }) {
      storage.calls.push({ op: "signRead", ...input });
      storage.failIfSet("sign_read");
      return { url: "https://storage.fake.invalid/read", expiresAt: new Date().toISOString() };
    },
  };
  return storage;
}

interface LogLine {
  level: string;
  message: string;
  fields: LogFields;
}

function recordingLogger(lines: LogLine[], bound: LogFields = {}): Logger {
  const line =
    (level: string) =>
    (message: string, fields: LogFields = {}) => {
      lines.push({ level, message, fields: { ...bound, ...fields } });
    };
  return {
    debug: line("debug"),
    info: line("info"),
    warn: line("warn"),
    error: line("error"),
    fatal: line("fatal"),
    child: (fields) => recordingLogger(lines, { ...bound, ...fields }),
  };
}

type Options = {
  /** The tax the database answers on each done job; left out: a database from before B721. */
  taxCents?: number;
  /** What export_to_build answers. */
  stored?: Record<string, unknown>;
  /** Jobs the saved filters match now. */
  jobs?: number;
  /** The list's count now, when it grew past what was listed. */
  totalJobs?: number;
  /** What finish_export answers: failed when a late retry is past the give-up time. */
  finished?: "ready" | "failed";
};

function setup(options: Options = {}) {
  const jobs = options.jobs ?? 3000;
  const { taxCents } = options;
  const rows = Array.from({ length: jobs }, (_, i) => job(i + 1)).map((one) =>
    taxCents === undefined
      ? one
      : { ...one, tax_cents: one.amount_cents === null ? null : taxCents },
  );
  const stored = options.stored ?? {
    outcome: "ok",
    state: "building",
    requested_by: OLIVE,
    filters: FILTERS,
    jobs,
  };
  // Steps in the order they happened, across the database and Storage.
  const order: string[] = [];
  let due: unknown[] = [];
  type Answer = (params: readonly unknown[]) => unknown[];
  /** A step the test orders, answering `answer` under its function's name too. */
  const step =
    (name: string, fn: string, answer: unknown): Answer =>
    () => {
      order.push(name);
      return [{ answer, [fn]: answer }];
    };
  const searchJobs: Answer = (params) => {
    const after = params[12] === null ? 0 : rows.findIndex((r) => r.id === params[12]) + 1;
    const items = rows.slice(after, after + Number(params[13]));
    const amount = rows.reduce(
      (sum, r) => sum + (r.status === "done" ? Number(r.amount_cents) : 0),
      0,
    );
    const tax =
      taxCents === undefined
        ? {}
        : { tax_cents: taxCents * rows.filter((r) => r.status === "done").length };
    const jobsNow = options.totalJobs ?? rows.length;
    return [
      {
        answer: {
          items,
          totals: [
            { business_id: BUSINESS, jobs: jobsNow, amount_cents: amount, unpaid_cents: 0, ...tax },
          ],
        },
      },
    ];
  };
  const answers: [string, Answer][] = [
    ["claim_queue", () => due.splice(0, 1)],
    ["queue_failed", () => [{ state: "waiting" }]],
    ["queue_done", () => []],
    ["export_to_build", () => [{ answer: stored, export_to_build: stored }]],
    ["finish_export", step("finish", "finish_export", { outcome: options.finished ?? "ready" })],
    ["fail_export", step("fail", "fail_export", { outcome: "failed" })],
    ["record_jobs_export", step("audit", "record_jobs_export", jobId(999))],
    ["record_queued_jobs_export", step("audit", "record_queued_jobs_export", jobId(998))],
    ["business_time_zone", () => [{ time_zone: "America/Chicago" }]],
    ["jobs.search_jobs(", searchJobs],
  ];
  const db = createFakeDb(
    (text, params) => answers.find(([name]) => text.includes(name))?.[1](params) ?? [],
  );
  const storage = fakeStorage();
  // The fake writer, with each put noted in `order`. `put` is the StorageWriter port (B173).
  const writer = storage as unknown as { put(input: Record<string, unknown>): Promise<void> };
  const storageWriter = {
    put: async (input: Record<string, unknown>) => {
      order.push("put");
      return writer.put(input);
    },
  };
  const spreadsheet = fakeSheets();
  const lines: LogLine[] = [];
  const app = createApp({
    logger: recordingLogger(lines),
    errorReporter: createFakeErrorReporter(),
    verifyToken: async (token) => {
      const found = callers[token];
      if (!found) throw new Error("unknown test token");
      return found;
    },
    db,
    spreadsheet,
    storage,
    storageWriter,
  } as Parameters<typeof createApp>[0]);
  const runItem = async () => {
    due = [exportItem];
    await app.queue.runDue();
  };
  const exportNow = (body: unknown) =>
    app.request("/v1/exports/jobs", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: "Bearer olive" },
      body: JSON.stringify(body),
    });
  const callsOf = (name: string) => db.calls.filter((c) => c.text.includes(name));
  const puts = () => storage.calls.filter((c) => (c.op as string) === "put");
  return { runItem, exportNow, db, storage, spreadsheet, lines, order, callsOf, puts };
}

describe("analytics.export_jobs queue handler", () => {
  it("LE13. Given a queued export, when the worker runs it, then one .xlsx with the same Jobs, Summary and Per tech sheets as `exportJobs` for those filters is put in the `exports` bucket at `<business_id>/<export_id>.xlsx`, and the row is `ready` with its size", async () => {
    // B304: the instant export takes at most EXPORT_INSTANT_MAX_JOBS, so compare at that size.
    const { runItem, exportNow, spreadsheet, puts, callsOf } = setup({
      jobs: EXPORT_INSTANT_MAX_JOBS,
    });

    await runItem();
    const instant = await exportNow(FILTERS);

    expect(instant.status).toBe(200);
    expect(((await instant.json()) as JobsExport).jobs).toBe(EXPORT_INSTANT_MAX_JOBS);
    expect(spreadsheet.built).toHaveLength(2);
    const [queued, direct] = spreadsheet.built;
    expect(queued?.sheets.map((s) => s.name)).toEqual(["Jobs", "Summary", "Per tech"]);
    expect(queued).toEqual(direct);
    expect(puts()).toHaveLength(1);
    const [put] = puts() as unknown as {
      bucket: string;
      path: string;
      bytes: Uint8Array;
      mimeType: string;
    }[];
    expect([put?.bucket, put?.path, put?.mimeType]).toEqual(["exports", PATH, XLSX_MIME_TYPE]);
    const finish = callsOf("analytics.finish_export(");
    expect(finish.map((c) => [c.userId, ...c.params.slice(0, 3)])).toEqual([
      ["system", BUSINESS, EXPORT, put?.bytes.length],
    ]);
    expect(callsOf("analytics.export_to_build(").map((c) => [c.userId, ...c.params])).toEqual([
      ["system", BUSINESS, EXPORT],
    ]);
    // The list is read as the person who asked, never as the system.
    const searches = callsOf("jobs.search_jobs(");
    expect(searches.length).toBeGreaterThan(0);
    expect(new Set(searches.map((c) => c.userId))).toEqual(new Set([OLIVE]));
    expect(callsOf("queue_done")).toHaveLength(1);
  });

  // Spec: agent-os/specs/2026-12-21-0230-instant-export-limit (B304)
  it("IL6. Given a queued export whose list holds 2,480 jobs, when the worker runs it, then the file is saved with 2,480 jobs and the export is `ready`", async () => {
    const { runItem, spreadsheet, puts, callsOf, order } = setup({ jobs: 2480 });

    await runItem();

    const jobsSheet = spreadsheet.built.at(-1)?.sheets.find((s) => s.name === "Jobs");
    expect(jobsSheet?.rows).toHaveLength(2480);
    expect(puts()).toHaveLength(1);
    expect(callsOf("analytics.fail_export(")).toEqual([]);
    expect(callsOf("analytics.finish_export(")).toHaveLength(1);
    expect(order).toEqual(["audit", "put", "finish"]);
  });

  it("LE14. Given a queued export, when the worker runs it, then one `export.run` audit row with the jobs count is written for the requester before the file is saved", async () => {
    const { runItem, callsOf, order } = setup();

    await runItem();

    const audit = callsOf("audit.record_queued_jobs_export(");
    expect(audit.map((c) => [c.userId, ...c.params.slice(0, 3)])).toEqual([
      [OLIVE, BUSINESS, EXPORT, 3000],
    ]);
    // The instant export's door writes a fresh row each call: the queued run never uses it.
    expect(callsOf("audit.record_jobs_export(")).toEqual([]);
    expect(order).toEqual(["audit", "put", "finish"]);
  });

  it("LE16. Given a ready export, when the same queue item runs again, then no second file, audit row or notification is made", async () => {
    const { runItem, callsOf, puts, spreadsheet } = setup({
      stored: { outcome: "ok", state: "ready", requested_by: OLIVE, filters: null, jobs: 3000 },
    });

    await runItem();

    expect(callsOf("analytics.export_to_build(")).toHaveLength(1);
    expect(puts()).toEqual([]);
    expect(spreadsheet.built).toEqual([]);
    expect(callsOf("audit.record_jobs_export(")).toEqual([]);
    expect(callsOf("audit.record_queued_jobs_export(")).toEqual([]);
    expect(callsOf("analytics.finish_export(")).toEqual([]);
    expect(callsOf("queue_done")).toHaveLength(1);
    expect(callsOf("queue_failed")).toEqual([]);
  });

  it("LE17. Given storage is down, when the worker runs the item, then the handler throws (the queue retries) and the row stays `building`", async () => {
    const { runItem, callsOf, storage } = setup();
    storage.fail = "unavailable";

    await runItem();

    expect(callsOf("analytics.export_to_build(")).toHaveLength(1);
    expect(storage.calls.map((c) => c.op as string)).toEqual(["put"]);
    expect(callsOf("queue_failed")).toHaveLength(1);
    expect(callsOf("queue_done")).toEqual([]);
    expect(callsOf("analytics.finish_export(")).toEqual([]);
    expect(callsOf("analytics.fail_export(")).toEqual([]);
  });

  it("LE18. Given the list grew past `EXPORT_MAX_JOBS` after queueing, when the worker runs it, then the row is `failed`, its filters are cleared and no file is saved", async () => {
    const { runItem, callsOf, puts, spreadsheet } = setup({
      jobs: 1000,
      totalJobs: EXPORT_MAX_JOBS + 1,
    });

    await runItem();

    expect(callsOf("analytics.export_to_build(")).toHaveLength(1);
    expect(callsOf("analytics.fail_export(").map((c) => [c.userId, ...c.params])).toEqual([
      ["system", BUSINESS, EXPORT],
    ]);
    expect(puts()).toEqual([]);
    expect(spreadsheet.built).toEqual([]);
    expect(callsOf("analytics.finish_export(")).toEqual([]);
    expect(callsOf("queue_done")).toHaveLength(1);
  });

  it("LE19. Given a run, when its logs are read, then they hold the exportId, businessId, count and outcome, and never a filter value, name, storage path or url", async () => {
    const { runItem, lines, puts } = setup();

    await runItem();

    expect(puts()).toHaveLength(1);
    expect(
      lines.some(
        (l) =>
          l.fields.exportId === EXPORT &&
          l.fields.businessId === BUSINESS &&
          l.fields.jobs === 3000 &&
          l.fields.outcome === "ready",
      ),
    ).toBe(true);
    const written = JSON.stringify(lines);
    for (const secret of [
      "5125550123",
      "canceled",
      "Customer",
      "Ross Ave",
      "Mike",
      ".xlsx",
      "http",
    ]) {
      expect(written).not.toContain(secret);
    }
  });

  it("LE20. Given an export becomes ready, when the worker saves it, then the requester's notice is made by analytics.finish_export only (one call), and the handler pushes nothing itself", async () => {
    const { runItem, callsOf, db } = setup();

    await runItem();

    expect(callsOf("analytics.finish_export(")).toHaveLength(1);
    expect(db.calls.filter((c) => /messaging\.|add_event/.test(c.text))).toEqual([]);
  });

  it("LE39. Given Storage was down on the first try, when the queue item runs again, then both runs record the audit row keyed on the same export (the database keeps one row) and the file is saved once", async () => {
    const { runItem, callsOf, storage, puts } = setup();
    storage.fail = "unavailable";
    await runItem();
    storage.fail = undefined;

    await runItem();

    const audit = callsOf("audit.record_queued_jobs_export(");
    expect(audit.map((c) => [c.userId, ...c.params.slice(0, 3)])).toEqual([
      [OLIVE, BUSINESS, EXPORT, 3000],
      [OLIVE, BUSINESS, EXPORT, 3000],
    ]);
    expect(callsOf("audit.record_jobs_export(")).toEqual([]);
    expect(puts()).toHaveLength(2);
    expect(callsOf("analytics.finish_export(")).toHaveLength(1);
    expect(callsOf("queue_failed")).toHaveLength(1);
    expect(callsOf("queue_done")).toHaveLength(1);
  });

  it("LE38. Given a late retry past EXPORT_GIVE_UP_MINUTES, when analytics.finish_export answers failed, then the handler logs outcome failed and ends the item", async () => {
    const { runItem, callsOf, lines } = setup({ finished: "failed" });

    await runItem();

    expect(callsOf("analytics.finish_export(")).toHaveLength(1);
    expect(lines.some((l) => l.fields.exportId === EXPORT && l.fields.outcome === "failed")).toBe(
      true,
    );
    expect(lines.some((l) => l.fields.outcome === "ready")).toBe(false);
    expect(callsOf("queue_done")).toHaveLength(1);
  });

  it("Given any run (ready, too many jobs, late), when the handler calls export_to_build, finish_export or fail_export, then it does so with no caller (db.asSystem), never as a person (rls.md)", async () => {
    const runs = [
      setup(),
      setup({ jobs: 1000, totalJobs: EXPORT_MAX_JOBS + 1 }),
      setup({ finished: "failed" }),
    ];
    for (const run of runs) await run.runItem();

    const noCaller = runs.flatMap((run) =>
      run.db.calls.filter((c) =>
        /analytics\.(export_to_build|finish_export|fail_export)\(/.test(c.text),
      ),
    );
    expect(noCaller.length).toBe(6);
    expect(new Set(noCaller.map((c) => c.userId))).toEqual(new Set(["system"]));
  });
});

// Spec: agent-os/specs/2026-12-26-0900-tax-on-top/b721.md (B721).
describe("analytics.export_jobs queue handler with tax", () => {
  it("R13. Given a taxed job in the list, when the queued export is built, then it has Tax and Total as `exportJobs` has", async () => {
    // Jobs 1 to 6 are done, 7 is canceled: $300.21 and 6 times $8 of tax.
    const { runItem, exportNow, spreadsheet } = setup({ jobs: 7, taxCents: 800 });

    await runItem();
    await exportNow(FILTERS);

    const [queued, direct] = spreadsheet.built;
    expect(
      queued?.sheets.map((one) => one.columns.filter((c) => c === "Tax" || c === "Total")),
    ).toEqual([
      ["Tax", "Total"],
      ["Tax", "Total"],
      ["Tax", "Total"],
    ]);
    expect(queued?.sheets[1]?.rows).toEqual([[BUSINESS, 7, 300.21, 48, 348.21]]);
    expect(queued).toEqual(direct);
  });
});
