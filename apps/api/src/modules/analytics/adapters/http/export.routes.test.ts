// B27 acceptance, API side: POST /v1/exports/jobs through the app, with fakes. The list itself
// (who sees which job, the 24 hour window, filters) is decided by jobs.search_jobs; here a small
// fake database plays it, paging by (start, id) like the real one. The export must read the list
// only through the jobs module, in pages of 1,000, and write it with the spreadsheet port.
// Spec: agent-os/specs/2026-12-15-0200-history-export
// B193 (Per tech sheet): agent-os/specs/2026-12-15-1130-export-tech-summary
//
// Doors the builder must match:
// - `createApp({ ..., spreadsheet, audit })`: spreadsheet is a SpreadsheetWriter (fake from
//   integrations/spreadsheet), audit is an AuditLog (platform/audit)
// - the fake spreadsheet keeps the workbooks it was asked to build: `built: Workbook[]`, where
//   Workbook = { sheets: [{ name, columns: string[], rows: Cell[][] }] }, Cell = string | number | null
// - Jobs columns: Date, Job type, Customer, Address, Technician, Status, Payment, Amount, then
//   Business only when the list spans more than one business. Date is "yyyy-mm-dd HH:mm" in the
//   business time zone, Status and Payment are words ("Done", "Cash"), Amount is dollars as a number
// - sheets in this order: Jobs, Summary, Per tech
// - Summary columns: Business, Jobs, Amount. One row per business (all jobs, total done amount),
//   no tech rows
// - Per tech columns: Technician, Jobs, Done, Canceled, Amount, Average, then Business only when
//   the list spans more than one business. One row per (business, tech id): Jobs = all listed
//   jobs, Done and Canceled = those statuses, Amount = done amount in dollars, Average = Amount /
//   Done rounded half up to a cent, empty (null) when Done is 0. Jobs with no tech go on one
//   "Unassigned" row per business, last. Order per business: tech name, then tech id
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
    expect(sheet("Summary").rows[0]).toEqual([BUSINESS, 3, 350.25]);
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

const cents = (cell: unknown) => Math.round(Number(cell) * 100);
const columnSum = (rows: unknown[][], index: number) =>
  rows.reduce((sum, line) => sum + cents(line[index]), 0);

describe("POST /v1/exports/jobs Per tech sheet", () => {
  it("given an export, when the file is built, then it has the sheets Jobs, Summary and Per tech, in that order", async () => {
    const { exportJobs, spreadsheet } = setup([row(1)]);

    await exportJobs({});

    expect(spreadsheet.built.at(-1)?.sheets.map((s) => s.name)).toEqual([
      "Jobs",
      "Summary",
      "Per tech",
    ]);
  });

  it("given done jobs of two techs, when exported, then the Per tech sheet has one line per tech with jobs, done, canceled, amount and average, sorted by name", async () => {
    const rows = [
      row(1, { amount_cents: 5000 }),
      row(2, { amount_cents: 7000 }),
      row(3, { amount_cents: 2500, tech_id: ANN, tech_name: "Ann" }),
    ];
    const { exportJobs, sheet } = setup(rows);

    await exportJobs({});

    expect(sheet("Per tech").columns).toEqual([
      "Technician",
      "Jobs",
      "Done",
      "Canceled",
      "Amount",
      "Average",
    ]);
    const lines = sheet("Per tech").rows;
    expect(lines).toEqual([
      ["Ann", 1, 1, 0, 25, 25],
      ["Mike", 2, 2, 0, 120, 60],
    ]);
    // Moved from B27's Summary check: the tech lines add up to the business total.
    expect(columnSum(lines, 4)).toBe(cents(sheet("Summary").rows[0]?.[2]));
    expect(cents(sheet("Summary").rows[0]?.[2])).toBe(14500);
  });

  it("given a tech with done jobs of $50.00 and $300.25 and one canceled job, when exported, then their line shows 3 jobs, 2 done, 1 canceled, amount 350.25 and average 175.13 (17513 cents, half up)", async () => {
    const rows = [
      row(1, { amount_cents: 5000 }),
      row(2, { amount_cents: 30025 }),
      row(3, { status: "canceled", amount_cents: null, payment_method: null }),
    ];
    const { exportJobs, sheet } = setup(rows);

    await exportJobs({});

    expect(sheet("Per tech").rows).toEqual([["Mike", 3, 2, 1, 350.25, 175.13]]);
  });

  it("given a tech with only canceled or open jobs, when exported, then their line shows amount 0 and an empty average", async () => {
    const rows = [
      row(1, { status: "canceled", amount_cents: null, payment_method: null }),
      row(2, { status: "accepted", amount_cents: null, payment_method: null, closed_at: null }),
    ];
    const { exportJobs, sheet } = setup(rows);

    await exportJobs({});

    const [line] = sheet("Per tech").rows;
    expect(line?.slice(0, 5)).toEqual(["Mike", 2, 0, 1, 0]);
    expect([null, ""]).toContain(line?.[5]);
  });

  it("given two techs with the same name, when exported, then the Per tech sheet keeps one line per tech, not one per name", async () => {
    const rows = [
      row(1, { amount_cents: 5000 }),
      row(2, { amount_cents: 2500, tech_id: ANN, tech_name: "Mike" }),
    ];
    const { exportJobs, sheet } = setup(rows);

    await exportJobs({});

    // Same name: ordered by tech id (MIKE before ANN's id).
    expect(sheet("Per tech").rows).toEqual([
      ["Mike", 1, 1, 0, 50, 50],
      ["Mike", 1, 1, 0, 25, 25],
    ]);
  });

  it("given jobs with no tech, when exported, then they show on one Unassigned line, last", async () => {
    const rows = [
      row(1, { status: "new", tech_id: null, tech_name: null, amount_cents: null }),
      row(2, { amount_cents: 5000 }),
      row(3, { status: "canceled", tech_id: null, tech_name: null, amount_cents: null }),
      row(4, { amount_cents: 2500, tech_id: ANN, tech_name: "Zed" }),
    ];
    const { exportJobs, sheet } = setup(rows);

    await exportJobs({});

    const lines = sheet("Per tech").rows;
    expect(lines.filter((line) => line[0] === "Unassigned")).toHaveLength(1);
    expect(lines.map((line) => line[0])).toEqual(["Mike", "Zed", "Unassigned"]);
    expect(lines.at(-1)?.slice(0, 5)).toEqual(["Unassigned", 2, 0, 1, 0]);
    expect([null, ""]).toContain(lines.at(-1)?.[5]);
  });

  it("given any filters, when exported, then the Per tech Jobs column adds up to the Summary jobs and the Amount column to the Summary amount, which equal `searchJobs` totals", async () => {
    const rows = [
      row(1, { amount_cents: 5033 }),
      row(2, { amount_cents: 30025, tech_id: ANN, tech_name: "Ann" }),
      row(3, { amount_cents: 1999, tech_id: ANN, tech_name: "Ann" }),
      row(4, { status: "canceled", amount_cents: null, payment_method: null }),
      row(5, { status: "arrived", amount_cents: null, payment_method: null }),
      row(6, { status: "new", tech_id: null, tech_name: null, amount_cents: null }),
      row(7, { tech_id: null, tech_name: null, amount_cents: 1234 }),
    ];
    const { exportJobs, sheet } = setup(rows);

    const response = await exportJobs({
      statuses: ["done", "canceled", "arrived", "new"],
      paymentMethods: ["cash"],
      minAmountCents: 0,
    });

    const answer = (await response.json()) as JobsExport;
    const [total] = answer.totals;
    const lines = sheet("Per tech").rows;
    const summary = sheet("Summary").rows[0];
    expect(lines.reduce((sum, line) => sum + Number(line[1]), 0)).toBe(summary?.[1]);
    expect(columnSum(lines, 4)).toBe(cents(summary?.[2]));
    expect(summary?.[1]).toBe(total?.jobs);
    expect(cents(summary?.[2])).toBe(total?.amountCents);
    expect(total).toEqual({ businessId: BUSINESS, jobs: 7, amountCents: 38291 });
  });

  it("given an export, when the file is built, then the Summary sheet has one line per business (Business, Jobs, Amount) and no tech lines", async () => {
    const rows = [
      row(1, { amount_cents: 5000 }),
      row(2, { amount_cents: 2500, tech_id: ANN, tech_name: "Ann" }),
    ];
    const { exportJobs, sheet } = setup(rows);

    await exportJobs({});

    expect(sheet("Summary").columns).toEqual(["Business", "Jobs", "Amount"]);
    expect(sheet("Summary").rows).toEqual([[BUSINESS, 2, 75]]);
    expect(JSON.stringify(sheet("Summary").rows)).not.toMatch(/Mike|Ann/);
  });

  it("given filters that match no job, when exported, then the Per tech sheet has the header row only", async () => {
    const { exportJobs, sheet } = setup([]);

    const response = await exportJobs({ statuses: ["canceled"] });

    expect(response.status).toBe(200);
    expect(sheet("Per tech").rows).toEqual([]);
    expect(sheet("Per tech").columns).toEqual([
      "Technician",
      "Jobs",
      "Done",
      "Canceled",
      "Amount",
      "Average",
    ]);
  });
});

describe("POST /v1/exports/jobs Per tech permissions", () => {
  // Tech-own and business scoping is enforced and tested in the DB (jobs.search_jobs:
  // job-search.repo.test.ts, supabase/tests/job_search.sql); here the sheet keeps that answer.
  it("given a tech, when they export, then the Per tech sheet holds only their own line, never another tech's or an Unassigned line", async () => {
    // The database lists only the tech's own jobs for a caller without job.view_all.
    const { exportJobs, sheet, searchCalls } = setup([row(1), row(2, { amount_cents: 2500 })]);

    const response = await exportJobs({}, "mike");

    expect(response.status).toBe(200);
    expect(searchCalls().every((c) => c.userId === MIKE)).toBe(true);
    expect(sheet("Per tech").rows).toEqual([["Mike", 2, 2, 0, 75, 37.5]]);
    expect(JSON.stringify(sheet("Per tech").rows)).not.toMatch(/Unassigned|Ann/);
  });

  it("given a user of business A, when they export, then the Per tech sheet never holds a tech or amount of business B", async () => {
    // The database scopes by the caller's live actions; the file holds only what it answers.
    const { exportJobs, sheet, searchCalls } = setup([row(1, { amount_cents: 5000 })]);

    await exportJobs({}, "oliveSolo");

    expect(searchCalls().every((c) => c.userId === OLIVE)).toBe(true);
    expect(sheet("Per tech").columns).not.toContain("Business");
    expect(sheet("Per tech").rows).toEqual([["Mike", 1, 1, 0, 50, 50]]);
    expect(JSON.stringify(sheet("Per tech").rows)).not.toContain(OTHER_BUSINESS);
  });

  it("given a person active in two businesses, when they export with no businessId, then the Per tech sheet has a Business column and the same tech in both businesses gets one line per business, never added together", async () => {
    const rows = [
      row(1, { amount_cents: 5000 }),
      row(2, { business_id: SECOND_BUSINESS, amount_cents: 7000 }),
    ];
    const { exportJobs, sheet } = setup(rows);

    await exportJobs({});

    expect(sheet("Per tech").columns.at(-1)).toBe("Business");
    const lines = sheet("Per tech").rows;
    expect(lines).toHaveLength(2);
    expect(lines).toEqual(
      expect.arrayContaining([
        ["Mike", 1, 1, 0, 50, 50, BUSINESS],
        ["Mike", 1, 1, 0, 70, 70, SECOND_BUSINESS],
      ]),
    );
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
    expect(sheet("Summary").rows).toHaveLength(2);
    expect(sheet("Summary").rows).toEqual(
      expect.arrayContaining([
        [BUSINESS, 1, 50],
        [SECOND_BUSINESS, 1, 70],
      ]),
    );
  });
});

// Spec: agent-os/specs/2026-12-18-2201-month-drilldown (B266)
describe("POST /v1/exports/jobs drill-down filters (B266)", () => {
  it("[R3] given the same new filters, when POST /v1/exports/jobs, then the export asks searchJobs with them", async () => {
    const { exportJobs, searchCalls } = setup([row(1)]);

    const response = await exportJobs({
      leadSources: ["yelp"],
      weekdays: [0, 6],
      hours: [23],
      doneFrom: "2026-11-01T05:00:00.000Z",
      doneTo: "2026-12-01T06:00:00.000Z",
    });

    expect(response.status).toBe(200);
    const p = searchCalls()[0]?.params ?? [];
    expect(p).toHaveLength(19);
    expect(p[14]).toEqual(["yelp"]);
    expect(p[15]).toEqual([0, 6]);
    expect(p[16]).toEqual([23]);
    expect(new Date(String(p[17])).toISOString()).toBe("2026-11-01T05:00:00.000Z");
    expect(new Date(String(p[18])).toISOString()).toBe("2026-12-01T06:00:00.000Z");
  });
});
