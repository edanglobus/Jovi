// B27 acceptance, API side: POST /v1/exports/jobs through the app, with fakes. The list itself
// (who sees which job, the 24 hour window, filters) is decided by jobs.search_jobs; here a small
// fake database plays it, paging by (start, id) like the real one. The export must read the list
// only through the jobs module, in pages of 1,000, and write it with the spreadsheet port.
// Spec: agent-os/specs/2026-12-15-0200-history-export
//
// Doors the builder must match:
// - `createApp({ ..., spreadsheet, audit })`: spreadsheet is a SpreadsheetWriter (fake from
//   integrations/spreadsheet), audit is an AuditLog (platform/audit)
// - the fake spreadsheet keeps the workbooks it was asked to build: `built: Workbook[]`, where
//   Workbook = { sheets: [{ name, columns: string[], rows: Cell[][] }] }, Cell = string | number | null
// - Jobs columns: Date, Job type, Customer, Address, Technician, Status, Payment, Amount, then
//   Business only when the list spans more than one business. Date is "yyyy-mm-dd HH:mm" in the
//   business time zone, Status and Payment are words ("Done", "Cash"), Amount is dollars as a number
// - Summary columns: Business, Technician, Jobs, Amount. Per business one row with Technician
//   null (all jobs, total done amount), then one row per tech (done jobs, done amount)
// - the time zone is read with a statement that holds `business_time_zone`, $1 = business id,
//   answering [{ time_zone }]
import { type ApiError, EXPORT_MAX_JOBS, type JobsExport } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { createApp } from "../../../../app";
import { createFakeSpreadsheetWriter } from "../../../../integrations/spreadsheet";
import { createInMemoryAuditLog } from "../../../../platform/audit";
import { createFakeDb } from "../../../../platform/db";
import type { Caller } from "../../../../platform/http";
import { createLogger } from "../../../../platform/logger";
import { createFakeErrorReporter } from "../../../../platform/monitoring";

const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const MIKE = "0193b6a0-7c00-7000-8000-0000000000a1";
const ANN = "0193b6a0-7c00-7000-8000-0000000000a2";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const SECOND_BUSINESS = "0193b6a0-7c00-7000-8000-00000000000c";
const OTHER_BUSINESS = "0193b6a0-7c00-7000-8000-00000000000b";
const CUSTOMER = "0193b6a0-7c00-7000-8000-0000000000d1";
const jobId = (n: number) => `0193b6a0-7c00-7000-8000-${String(n).padStart(12, "1")}`;

const callers: Record<string, Caller> = {
  olive: {
    userId: OLIVE,
    businesses: { [BUSINESS]: ["job.view_all"], [SECOND_BUSINESS]: ["job.view_all"] },
  },
  oliveSolo: { userId: OLIVE, businesses: { [BUSINESS]: ["job.view_all"] } },
  mike: { userId: MIKE, businesses: { [BUSINESS]: ["job.accept"] } },
};

type Row = Record<string, unknown> & { id: string; business_id: string; status: string };

const row = (n: number, more: Record<string, unknown> = {}): Row => ({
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
  // Newest first: a higher n starts earlier.
  start: `2026-11-20T${String(20 - (n % 20)).padStart(2, "0")}:00:00.000000+00:00`,
  closed_at: "2026-11-20T21:00:00+00:00",
  amount_cents: 5000,
  payment_method: "cash",
  ...more,
});

function totalsOf(rows: Row[]) {
  const byBusiness = new Map<string, { jobs: number; amount_cents: number }>();
  for (const r of rows) {
    const line = byBusiness.get(r.business_id) ?? { jobs: 0, amount_cents: 0 };
    line.jobs += 1;
    if (r.status === "done") line.amount_cents += Number(r.amount_cents ?? 0);
    byBusiness.set(r.business_id, line);
  }
  return [...byBusiness].map(([business_id, line]) => ({ business_id, ...line }));
}

function setup(rows: Row[] = [row(1)], options: { totalJobs?: number; zone?: string } = {}) {
  const db = createFakeDb((text, params) => {
    if (text.includes("business_time_zone")) {
      return [{ time_zone: options.zone ?? "America/Chicago" }];
    }
    // jobs.search_jobs: $12 after_start, $13 after_id, $14 page size (limit + 1)
    const after = params[12] === null ? 0 : rows.findIndex((r) => r.id === params[12]) + 1;
    const items = rows.slice(after, after + Number(params[13]));
    const totals = totalsOf(rows);
    if (options.totalJobs !== undefined && totals[0]) totals[0].jobs = options.totalJobs;
    return [{ answer: { items, totals } }];
  });
  const spreadsheet = createFakeSpreadsheetWriter();
  const audit = createInMemoryAuditLog();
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
    audit,
  });
  const exportJobs = (body: unknown, token: string | null = "olive") =>
    app.request("/v1/exports/jobs", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(body),
    });
  const searchCalls = () => db.calls.filter((c) => c.text.includes("jobs.search_jobs("));
  const sheet = (name: string) => {
    const found = spreadsheet.built.at(-1)?.sheets.find((s) => s.name === name);
    if (!found) throw new Error(`no ${name} sheet was built`);
    return found;
  };
  return { exportJobs, db, spreadsheet, audit, searchCalls, sheet };
}

const errorOf = async (response: Response) => ((await response.json()) as ApiError).error;

describe("POST /v1/exports/jobs", () => {
  it("given an owner with jobs, when they export with filters, then the Jobs sheet holds exactly the jobs searchJobs lists for the same filters, every page, in the same order", async () => {
    const rows = Array.from({ length: 2500 }, (_, i) => row(i + 1));
    const { exportJobs, sheet, searchCalls } = setup(rows);

    const response = await exportJobs({ statuses: ["done"], paymentMethods: ["cash"] });

    expect(response.status).toBe(200);
    expect(sheet("Jobs").rows.map((r) => r[2])).toEqual(rows.map((r) => r.customer_name));
    expect(searchCalls()).toHaveLength(3);
    for (const call of searchCalls()) {
      expect(call.params[2]).toEqual(["done"]);
      expect(call.params[6]).toEqual(["cash"]);
      expect(call.params[13]).toBe(1001);
    }
  });

  it("given done jobs of $50.00 and $300.25 and a canceled job, when exported, then jobs, totals and the Summary sheet equal searchJobs totals for the same filters (3 jobs, 35025 cents)", async () => {
    const rows = [
      row(1, { amount_cents: 5000 }),
      row(2, { amount_cents: 30025 }),
      row(3, { status: "canceled", amount_cents: null, payment_method: null }),
    ];
    const { exportJobs, sheet } = setup(rows);

    const response = await exportJobs({});

    const answer = (await response.json()) as JobsExport;
    expect(answer.jobs).toBe(3);
    expect(answer.totals).toEqual([{ businessId: BUSINESS, jobs: 3, amountCents: 35025 }]);
    expect(sheet("Summary").rows[0]).toEqual([BUSINESS, null, 3, 350.25]);
  });

  it("given a done job, when exported, then its row shows date in the business time zone, job type, customer, address, technician, status, payment method and the amount in dollars with 2 decimals", async () => {
    const done = row(1, { start: "2026-12-01T03:30:00.000000+00:00", amount_cents: 30025 });
    const { exportJobs, sheet, spreadsheet } = setup([done], { zone: "America/Chicago" });

    const response = await exportJobs({});

    expect(response.status).toBe(200);
    expect(sheet("Jobs").columns.slice(0, 8)).toEqual([
      "Date",
      "Job type",
      "Customer",
      "Address",
      "Technician",
      "Status",
      "Payment",
      "Amount",
    ]);
    expect(sheet("Jobs").rows[0]).toEqual([
      "2026-11-30 21:30",
      "Car lockout",
      "Customer 1",
      "1 Ross Ave",
      "Mike",
      "Done",
      "Cash",
      300.25,
    ]);
    expect(spreadsheet.built).toHaveLength(1);
  });

  it("given done jobs of two techs, when exported, then the Summary sheet has one line per tech with their jobs and done amount, and they add up to the business total", async () => {
    const rows = [
      row(1, { amount_cents: 5000 }),
      row(2, { amount_cents: 7000 }),
      row(3, { amount_cents: 2500, tech_id: ANN, tech_name: "Ann" }),
    ];
    const { exportJobs, sheet } = setup(rows);

    await exportJobs({});

    const lines = sheet("Summary").rows;
    expect(lines).toEqual([
      [BUSINESS, null, 3, 145],
      [BUSINESS, "Ann", 1, 25],
      [BUSINESS, "Mike", 2, 120],
    ]);
    const techTotal = lines.slice(1).reduce((sum, line) => sum + Number(line[3]), 0);
    expect(techTotal).toBe(lines[0]?.[3]);
  });

  it("given two techs with the same name, when exported, then the Summary keeps one line per tech, not one per name", async () => {
    const rows = [
      row(1, { amount_cents: 5000 }),
      row(2, { amount_cents: 2500, tech_id: ANN, tech_name: "Mike" }),
    ];
    const { exportJobs, sheet } = setup(rows);

    await exportJobs({});

    expect(sheet("Summary").rows).toEqual([
      [BUSINESS, null, 2, 75],
      [BUSINESS, "Mike", 1, 50],
      [BUSINESS, "Mike", 1, 25],
    ]);
  });

  it("given filters that match no job, when exported, then the file has the header row only and totals are empty", async () => {
    const { exportJobs, sheet } = setup([]);

    const response = await exportJobs({ statuses: ["canceled"] });

    expect(response.status).toBe(200);
    const answer = (await response.json()) as JobsExport;
    expect(answer.jobs).toBe(0);
    expect(answer.totals).toEqual([]);
    expect(sheet("Jobs").rows).toEqual([]);
    expect(sheet("Jobs").columns).toContain("Date");
  });

  it("given more than EXPORT_MAX_JOBS matching jobs, when exported, then 422 export_too_large and no file is built", async () => {
    const rows = Array.from({ length: 1000 }, (_, i) => row(i + 1));
    const { exportJobs, spreadsheet, searchCalls } = setup(rows, {
      totalJobs: EXPORT_MAX_JOBS + 1,
    });

    const response = await exportJobs({});

    expect(response.status).toBe(422);
    expect((await errorOf(response)).code).toBe("export_too_large");
    expect(spreadsheet.built).toHaveLength(0);
    expect(searchCalls()).toHaveLength(1);
  });

  it("given an export, when it is done, then one export.run audit entry per business in the file is recorded with the caller, and no personal value", async () => {
    const rows = [row(1), row(2, { business_id: SECOND_BUSINESS })];
    const { exportJobs, audit } = setup(rows);

    await exportJobs({});

    const entries = audit.entries().filter((e) => e.action === "export.run");
    expect(entries.map((e) => e.businessId).sort()).toEqual([BUSINESS, SECOND_BUSINESS].sort());
    expect(entries.every((e) => e.actorUserId === OLIVE)).toBe(true);
    expect(JSON.stringify(entries)).not.toMatch(/Customer 1|Ross Ave|Mike/);
  });
});

describe("POST /v1/exports/jobs errors", () => {
  it("given minAmountCents above maxAmountCents, when exporting, then 400 validation_failed with path maxAmountCents", async () => {
    const { exportJobs, spreadsheet } = setup();

    const response = await exportJobs({ minAmountCents: 9000, maxAmountCents: 1000 });

    expect(response.status).toBe(400);
    const error = await errorOf(response);
    expect(error.code).toBe("validation_failed");
    expect(error.details).toEqual(
      expect.arrayContaining([expect.objectContaining({ path: "maxAmountCents" })]),
    );
    expect(spreadsheet.built).toHaveLength(0);
  });

  it("given from not before to, when exporting, then 400 validation_failed with path to", async () => {
    const { exportJobs } = setup();

    const response = await exportJobs({
      from: "2026-12-01T06:00:00.000Z",
      to: "2026-11-01T05:00:00.000Z",
    });

    expect(response.status).toBe(400);
    const error = await errorOf(response);
    expect(error.code).toBe("validation_failed");
    expect(error.details).toEqual(
      expect.arrayContaining([expect.objectContaining({ path: "to" })]),
    );
  });

  it("given no token, when exporting, then 401 not_signed_in", async () => {
    const { exportJobs } = setup();

    const response = await exportJobs({}, null);

    expect(response.status).toBe(401);
    expect((await errorOf(response)).code).toBe("not_signed_in");
  });
});

describe("POST /v1/exports/jobs permissions", () => {
  it("given a tech, when they export with no filters, then the file holds only jobs they hold, never another tech's", async () => {
    // The database lists only the tech's own jobs for a caller without job.view_all.
    const { exportJobs, sheet, searchCalls } = setup([row(1)]);

    const response = await exportJobs({}, "mike");

    expect(response.status).toBe(200);
    expect(searchCalls().every((c) => c.userId === MIKE)).toBe(true);
    expect(sheet("Jobs").rows.map((r) => r[4])).toEqual(["Mike"]);
  });

  it("given a tech's own job closed 24 hours ago or more, when exported, then its customer and address cells are empty", async () => {
    const old = row(1, { customer_name: null, address: null });
    const { exportJobs, sheet } = setup([old]);

    await exportJobs({}, "mike");

    const [line] = sheet("Jobs").rows;
    expect([null, ""]).toContain(line?.[2]);
    expect([null, ""]).toContain(line?.[3]);
  });

  it("given a user of business A, when they export with or without filters, then the file never holds a job or total of business B", async () => {
    // The database scopes by the caller's live actions; the file holds only what it answers.
    const { exportJobs, sheet, searchCalls } = setup([row(1)]);

    const response = await exportJobs({ statuses: ["done"] }, "oliveSolo");

    const answer = (await response.json()) as JobsExport;
    expect(answer.totals.map((t) => t.businessId)).toEqual([BUSINESS]);
    expect(JSON.stringify(sheet("Summary").rows)).not.toContain(OTHER_BUSINESS);
    expect(searchCalls().every((c) => c.userId === OLIVE)).toBe(true);
  });

  it("given a user of business A, when they export with businessId of business B, then 404 not_found", async () => {
    const { exportJobs, spreadsheet, searchCalls } = setup();

    const response = await exportJobs({ businessId: OTHER_BUSINESS }, "oliveSolo");

    expect(response.status).toBe(404);
    expect((await errorOf(response)).code).toBe("not_found");
    expect(searchCalls()).toHaveLength(0);
    expect(spreadsheet.built).toHaveLength(0);
  });

  it("given a person active in two businesses, when they export with no businessId, then the file has a Business column and the Summary has one total per business, never added together", async () => {
    const rows = [
      row(1, { amount_cents: 5000 }),
      row(2, { business_id: SECOND_BUSINESS, amount_cents: 7000 }),
    ];
    const { exportJobs, sheet } = setup(rows);

    const response = await exportJobs({});

    const answer = (await response.json()) as JobsExport;
    expect(answer.totals).toHaveLength(2);
    expect(sheet("Jobs").columns.at(-1)).toBe("Business");
    const totals = sheet("Summary").rows.filter((line) => line[1] === null);
    expect(totals).toEqual(
      expect.arrayContaining([
        [BUSINESS, null, 1, 50],
        [SECOND_BUSINESS, null, 1, 70],
      ]),
    );
  });
});
