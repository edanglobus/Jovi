// B27 acceptance, API side: POST /v1/exports/jobs through the app, with fakes. The list itself
// (who sees which job, the 24 hour window, filters) is decided by jobs.search_jobs; here a small
// fake database plays it, paging by (start, id) like the real one. The export must read the list
// only through the jobs module, in pages of 1,000, and write it with the spreadsheet port.
// Spec: agent-os/specs/2026-12-15-0200-history-export
// B193 (Per tech sheet): agent-os/specs/2026-12-15-1130-export-tech-summary
//
// Doors the builder must match:
// - `createApp({ ..., spreadsheet })`: spreadsheet is a SpreadsheetWriter (fake from
//   integrations/spreadsheet)
// - the fake spreadsheet keeps the workbooks it was asked to build: `built: Workbook[]`, where
//   Workbook = { sheets: [{ name, columns: string[], rows: Cell[][] }] }, Cell = string | number | null
// - Jobs columns: Date, Job type, Customer, Address, Technician, Status, Payment, Amount, then
//   Business only when the list spans more than one business. Date is "yyyy-mm-dd HH:mm" in the
//   business time zone, Status and Payment are words ("Done", "Cash"), Amount is dollars as a number
// - sheets in this order: Jobs, Summary, Per tech
// - Summary columns: Business, Jobs, Amount. One row per business (all jobs, total done amount),
//   no tech rows. Business is its name (B887)
// - Per tech columns: Technician, Jobs, Done, Canceled, Amount, Average, then Business only when
//   the list spans more than one business. One row per (business, tech id): Jobs = all listed
//   jobs, Done and Canceled = those statuses, Amount = done amount in dollars, Average = Amount /
//   Done rounded half up to a cent, empty (null) when Done is 0. Jobs with no tech go on one
//   "Unassigned" row per business, last. Order per business: tech name, then tech id
// - the time zone is read with a statement that holds `business_time_zone`, $1 = business id,
//   answering [{ time_zone }]
// B268: the audit row goes through the export's own database door, before the file is built:
// one statement per business in `totals` holding `audit.record_jobs_export($1, $2)`, $1 = the
// business id, $2 = that business's job count, all in one `db.asCaller` (one transaction) as the
// caller. It raises 42501 when the caller lost the right live (API: 403 permission_denied, no
// file). The old `audit.record_export` door is gone (B269).
// Spec: agent-os/specs/2026-12-19-0230-export-audit-doors
import { type ApiError, EXPORT_INSTANT_MAX_JOBS, type JobsExport } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { createApp } from "../../../../app";
import { createFakeSpreadsheetWriter } from "../../../../integrations/spreadsheet";
import { createFakeDb, type Db, dbRefused, type FakeDbCall } from "../../../../platform/db";
import type { Caller } from "../../../../platform/http";
import { createLogger } from "../../../../platform/logger";
import { createFakeErrorReporter } from "../../../../platform/monitoring";

const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const MIKE = "0193b6a0-7c00-7000-8000-0000000000a1";
const ANN = "0193b6a0-7c00-7000-8000-0000000000a2";
// Erased in the business (B232): their rows keep the tech id, the name reads null.
const DANI = "0193b6a0-7c00-7000-8000-0000000000a4";
const EVE = "0193b6a0-7c00-7000-8000-0000000000a5";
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
  // Sees every job but has no export.run.
  dispatcher: { userId: ANN, businesses: { [BUSINESS]: ["job.view_all"] } },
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
  unpaid_invoice: null,
  quoted_price_cents: null,
  tax_basis_points: null,
  notes: null,
  ...more,
});

function totalsOf(rows: Row[]) {
  const byBusiness = new Map<
    string,
    { jobs: number; amount_cents: number; unpaid_cents: number; tax_cents?: number }
  >();
  for (const r of rows) {
    const line = byBusiness.get(r.business_id) ?? { jobs: 0, amount_cents: 0, unpaid_cents: 0 };
    line.jobs += 1;
    if (r.status === "done") line.amount_cents += Number(r.amount_cents ?? 0);
    // Rows without the key are a database from before B721: its totals have none either.
    if (r.tax_cents !== undefined) line.tax_cents = (line.tax_cents ?? 0) + Number(r.tax_cents);
    byBusiness.set(r.business_id, line);
  }
  return [...byBusiness].map(([business_id, line]) => ({ business_id, ...line }));
}

type Options = {
  totalJobs?: number;
  zone?: string;
  /** The door refuses (42501) the caller in this business, as when a right was removed live. */
  refuseDoorIn?: string;
};

/** One audit row the door kept: only rows of transactions that finished are kept. */
type DoorRow = { userId: string; businessId: unknown; jobs: unknown };

function setup(rows: Row[] = [row(1)], options: Options = {}) {
  // How many files were built when the audit door ran, one number per call.
  const builtAtDoor: number[] = [];
  const inner = createFakeDb((text, params) => {
    if (text.includes("record_jobs_export")) {
      builtAtDoor.push(spreadsheet.built.length);
      if (params[0] === options.refuseDoorIn) {
        throw dbRefused("only someone who may export these jobs records the export");
      }
      return [{ record_jobs_export: "0193b6a0-7c00-7000-8000-0000000000f1" }];
    }
    if (text.includes("my_businesses")) {
      const mine = { owner: true, features: [] };
      return [
        {
          answer: [
            { id: BUSINESS, name: "Key Pro", ...mine },
            { id: SECOND_BUSINESS, name: "Bright Locks", ...mine },
          ],
        },
      ];
    }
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
  // Each asCaller is one transaction: door rows are kept only when it finishes.
  let transactions = 0;
  const transactionOf: { text: string; transaction: number }[] = [];
  const kept: DoorRow[] = [];
  const db: Db & { calls: FakeDbCall[] } = {
    ...inner,
    calls: inner.calls,
    asCaller: async (userId, work) => {
      transactions += 1;
      const transaction = transactions;
      const staged: DoorRow[] = [];
      const answer = await inner.asCaller(userId, (query) =>
        work(async (text, params = []) => {
          transactionOf.push({ text, transaction });
          const result = await query(text, params);
          if (text.includes("record_jobs_export")) {
            staged.push({ userId, businessId: params[0], jobs: params[1] });
          }
          return result as never;
        }),
      );
      kept.push(...staged);
      return answer;
    },
  };
  const spreadsheet = createFakeSpreadsheetWriter();
  // Any statement on the audit schema; refused or read-only requests send none.
  const auditCalls = () => db.calls.filter((c) => /\baudit\./.test(c.text));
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
  const doorCalls = () => db.calls.filter((c) => c.text.includes("audit.record_jobs_export"));
  const doorTransactions = () =>
    transactionOf
      .filter((c) => c.text.includes("audit.record_jobs_export"))
      .map((c) => c.transaction);
  return {
    exportJobs,
    db,
    spreadsheet,
    auditCalls,
    searchCalls,
    sheet,
    doorCalls,
    doorTransactions,
    builtAtDoor,
    kept,
  };
}

const errorOf = async (response: Response) => ((await response.json()) as ApiError).error;

describe("POST /v1/exports/jobs", () => {
  it("given an owner with jobs, when they export with filters, then the Jobs sheet holds exactly the jobs searchJobs lists for the same filters, every page, in the same order", async () => {
    // B304: at most EXPORT_INSTANT_MAX_JOBS (2,000) jobs, so two pages of 1,000.
    const rows = Array.from({ length: EXPORT_INSTANT_MAX_JOBS }, (_, i) => row(i + 1));
    const { exportJobs, sheet, searchCalls } = setup(rows);

    const response = await exportJobs({ statuses: ["done"], paymentMethods: ["cash"] });

    expect(response.status).toBe(200);
    expect(sheet("Jobs").rows.map((r) => r[2])).toEqual(rows.map((r) => r.customer_name));
    expect(searchCalls()).toHaveLength(2);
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
    expect(sheet("Summary").rows[0]).toEqual(["Key Pro", 3, 350.25]);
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

  // Spec: agent-os/specs/2026-12-23-1331-one-status-word (B481).
  it("Given jobs in each status, when they are exported to Excel, then the Status column has the shared words", async () => {
    const statuses = ["new", "offered", "accepted", "on_the_way", "arrived", "done", "canceled"];
    const { exportJobs, sheet } = setup(statuses.map((status, i) => row(i + 1, { status })));

    await exportJobs({});

    const { columns, rows } = sheet("Jobs");
    const status = columns.indexOf("Status");
    expect(rows.map((line) => line[status])).toEqual([
      "Needs a tech",
      "Needs a tech",
      "Accepted",
      "On the way",
      "Arrived",
      "Done",
      "Canceled",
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

  it("given more than EXPORT_INSTANT_MAX_JOBS matching jobs, when exported, then 422 export_too_large and no file is built", async () => {
    const rows = Array.from({ length: 1000 }, (_, i) => row(i + 1));
    const { exportJobs, spreadsheet, searchCalls } = setup(rows, {
      totalJobs: EXPORT_INSTANT_MAX_JOBS + 1,
    });

    const response = await exportJobs({});

    expect(response.status).toBe(422);
    expect((await errorOf(response)).code).toBe("export_too_large");
    expect(spreadsheet.built).toHaveLength(0);
    expect(searchCalls()).toHaveLength(1);
  });

  it("given an export, when it is done, then one export.run audit row per business in the file is recorded through the door with the caller, and no personal value", async () => {
    const rows = [row(1), row(2, { business_id: SECOND_BUSINESS })];
    const { exportJobs, doorCalls, kept } = setup(rows);

    await exportJobs({});

    expect(kept.map((r) => r.businessId).sort()).toEqual([BUSINESS, SECOND_BUSINESS].sort());
    expect(kept.every((r) => r.userId === OLIVE)).toBe(true);
    expect(JSON.stringify(doorCalls())).not.toMatch(/Customer 1|Ross Ave|Mike/);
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
    expect(sheet("Summary").rows).toEqual([["Key Pro", 2, 75]]);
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
        ["Mike", 1, 1, 0, 50, 50, "Key Pro"],
        ["Mike", 1, 1, 0, 70, 70, "Bright Locks"],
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

  it("given a tech's own closed job, when exported, then its customer and address cells are empty", async () => {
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
        ["Key Pro", 1, 50],
        ["Bright Locks", 1, 70],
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
      cancelKinds: ["price_too_high"],
      canceledFrom: "2026-11-01T05:00:00.000Z",
      canceledTo: "2026-12-01T06:00:00.000Z",
      unpaid: true,
    });

    expect(response.status).toBe(200);
    const p = searchCalls()[0]?.params ?? [];
    expect(p).toHaveLength(23);
    expect(p.slice(19)).toEqual([
      ["price_too_high"],
      "2026-11-01T05:00:00.000Z",
      "2026-12-01T06:00:00.000Z",
      true,
    ]);
    expect(p[14]).toEqual(["yelp"]);
    expect(p[15]).toEqual([0, 6]);
    expect(p[16]).toEqual([23]);
    expect(new Date(String(p[17])).toISOString()).toBe("2026-11-01T05:00:00.000Z");
    expect(new Date(String(p[18])).toISOString()).toBe("2026-12-01T06:00:00.000Z");
  });
});

// Spec: agent-os/specs/2026-12-19-0230-export-audit-doors (B268)
describe("POST /v1/exports/jobs audit door (B268)", () => {
  it("Given jobs in two businesses, when the person exports with no businessId, then audit.record_jobs_export runs as the caller once per business with that business's job count, in one transaction", async () => {
    const rows = [row(1), row(2), row(3, { business_id: SECOND_BUSINESS })];
    const { exportJobs, doorCalls, doorTransactions } = setup(rows);

    const response = await exportJobs({});

    expect(response.status).toBe(200);
    expect(doorCalls()).toHaveLength(2);
    expect(doorCalls().every((c) => c.userId === OLIVE)).toBe(true);
    expect(doorCalls()[0]?.text).toContain("audit.record_jobs_export($1, $2)");
    expect(doorCalls().map((c) => c.params)).toEqual(
      expect.arrayContaining([
        [BUSINESS, 2],
        [SECOND_BUSINESS, 1],
      ]),
    );
    expect(new Set(doorTransactions()).size).toBe(1);
  });

  it("Given an export, when it runs, then the audit door is called before the file is built, and audit.record_export is not called", async () => {
    const { exportJobs, builtAtDoor, spreadsheet, auditCalls, doorCalls, db } = setup([row(1)]);

    await exportJobs({});

    expect(builtAtDoor).toEqual([0]);
    expect(spreadsheet.built).toHaveLength(1);
    expect(auditCalls().map((c) => c.text)).toEqual(doorCalls().map((c) => c.text));
    expect(db.calls.some((c) => c.text.includes("audit.record_export("))).toBe(false);
  });

  it("Given an owner whose export.run was removed after the token was issued, when they export, then 403 permission_denied and no file is built", async () => {
    const { exportJobs, spreadsheet, doorCalls } = setup([row(1)], { refuseDoorIn: BUSINESS });

    const response = await exportJobs({}, "oliveSolo");

    expect(response.status).toBe(403);
    expect((await errorOf(response)).code).toBe("permission_denied");
    expect(doorCalls()).toHaveLength(1);
    expect(spreadsheet.built).toHaveLength(0);
  });

  it("Given a person in two businesses refused by the door in the second, when they export, then 403 permission_denied, no file and no audit row in either business", async () => {
    const rows = [row(1), row(2, { business_id: SECOND_BUSINESS })];
    const { exportJobs, spreadsheet, doorCalls, kept } = setup(rows, {
      refuseDoorIn: SECOND_BUSINESS,
    });

    const response = await exportJobs({});

    expect(response.status).toBe(403);
    expect((await errorOf(response)).code).toBe("permission_denied");
    expect(doorCalls().length).toBeGreaterThan(0);
    expect(spreadsheet.built).toHaveLength(0);
    expect(kept).toEqual([]);
  });

  it("Given a member without export.run who sees every job, when they export jobs, then they get 403 and no audit row (B268 behavior, unchanged)", async () => {
    // The database door checks export.run live and refuses with 42501.
    const { exportJobs, spreadsheet, doorCalls, kept } = setup([row(1)], {
      refuseDoorIn: BUSINESS,
    });

    const response = await exportJobs({}, "dispatcher");

    expect(response.status).toBe(403);
    expect((await errorOf(response)).code).toBe("permission_denied");
    expect(doorCalls()).toHaveLength(1);
    expect(kept).toEqual([]);
    expect(spreadsheet.built).toHaveLength(0);
  });

  it("Given a tech, when they export their own jobs, then they still get the file and one audit row", async () => {
    const { exportJobs, spreadsheet, kept } = setup([row(1), row(2)]);

    const response = await exportJobs({}, "mike");

    expect(response.status).toBe(200);
    expect(spreadsheet.built).toHaveLength(1);
    expect(kept).toEqual([{ userId: MIKE, businessId: BUSINESS, jobs: 2 }]);
  });

  it("Given more than EXPORT_INSTANT_MAX_JOBS jobs, when exported, then 422 export_too_large and the door is not called", async () => {
    const rows = Array.from({ length: 1000 }, (_, i) => row(i + 1));
    const { exportJobs, doorCalls, auditCalls, spreadsheet } = setup(rows, {
      totalJobs: EXPORT_INSTANT_MAX_JOBS + 1,
    });

    const response = await exportJobs({});

    expect(response.status).toBe(422);
    expect((await errorOf(response)).code).toBe("export_too_large");
    expect(doorCalls()).toHaveLength(0);
    expect(auditCalls()).toHaveLength(0);
    expect(spreadsheet.built).toHaveLength(0);
  });

  it("Given an export, when it is answered, then the file, its sheets and the answer are the same as before (B27 tests unchanged)", async () => {
    const rows = [row(1, { amount_cents: 5000 }), row(2, { amount_cents: 30025 })];
    const { exportJobs, spreadsheet, sheet, doorCalls } = setup(rows);

    const response = await exportJobs({});

    const answer = (await response.json()) as JobsExport;
    expect(doorCalls()).toHaveLength(1);
    expect(answer.jobs).toBe(2);
    expect(answer.totals).toEqual([{ businessId: BUSINESS, jobs: 2, amountCents: 35025 }]);
    expect(spreadsheet.built.at(-1)?.sheets.map((s) => s.name)).toEqual([
      "Jobs",
      "Summary",
      "Per tech",
    ]);
    expect(sheet("Summary").rows).toEqual([["Key Pro", 2, 350.25]]);
  });
});

describe("POST /v1/exports/jobs audit door permissions (B268)", () => {
  it("Given a user of business A, when they export jobs with businessId of business B, then 404 not_found and no audit row", async () => {
    const { exportJobs, doorCalls, auditCalls, kept } = setup();

    const response = await exportJobs({ businessId: OTHER_BUSINESS }, "oliveSolo");

    expect(response.status).toBe(404);
    expect((await errorOf(response)).code).toBe("not_found");
    expect(doorCalls()).toHaveLength(0);
    expect(auditCalls()).toHaveLength(0);
    expect(kept).toEqual([]);
  });

  it("Given a tech, when they export jobs with no filters, then the file holds only their own jobs and the audit row is in their business", async () => {
    // The database lists only the tech's own jobs for a caller without job.view_all.
    const { exportJobs, sheet, kept } = setup([row(1)]);

    const response = await exportJobs({}, "mike");

    expect(response.status).toBe(200);
    expect(sheet("Jobs").rows.map((r) => r[4])).toEqual(["Mike"]);
    expect(kept).toEqual([{ userId: MIKE, businessId: BUSINESS, jobs: 1 }]);
  });
});

// B288: a tech id with a null name says "Removed person", like the tech pay sheet (B283).
// Spec: agent-os/specs/2026-12-19-1200-settlement-export-removed-person
describe("POST /v1/exports/jobs removed person (B288)", () => {
  it('Given a job with Dani\'s tech id and a null tech name, when Olivia exports the list, then its Jobs sheet Technician cell reads "Removed person"', async () => {
    const { exportJobs, sheet } = setup([row(1, { tech_id: DANI, tech_name: null })]);

    const response = await exportJobs({});

    expect(response.status).toBe(200);
    const jobs = sheet("Jobs");
    expect(jobs.rows[0]?.[jobs.columns.indexOf("Technician")]).toBe("Removed person");
  });

  it("Given a job with no tech id, when Olivia exports the list, then its Jobs sheet Technician cell is still empty", async () => {
    const rows = [row(1, { status: "new", tech_id: null, tech_name: null, amount_cents: null })];
    const { exportJobs, sheet } = setup(rows);

    const response = await exportJobs({});

    expect(response.status).toBe(200);
    const jobs = sheet("Jobs");
    expect(jobs.rows[0]?.[jobs.columns.indexOf("Technician")]).toBeNull();
  });

  it('Given done jobs of Dani with a null tech name, when Olivia exports the list, then the Per tech sheet has a "Removed person" line with her jobs, done, canceled, amount and average', async () => {
    const dani = { tech_id: DANI, tech_name: null };
    const rows = [
      row(1, { amount_cents: 5000 }),
      row(2, { ...dani, amount_cents: 5000 }),
      row(3, { ...dani, amount_cents: 30025 }),
      row(4, { ...dani, status: "canceled", amount_cents: null, payment_method: null }),
    ];
    const { exportJobs, sheet } = setup(rows);

    await exportJobs({});

    expect(sheet("Per tech").rows).toEqual([
      ["Mike", 1, 1, 0, 50, 50],
      ["Removed person", 3, 2, 1, 350.25, 175.13],
    ]);
  });

  it('Given two erased people with null names, when Olivia exports the list, then the Per tech sheet keeps one "Removed person" line per tech id, not one line for both', async () => {
    const rows = [
      row(1, { tech_id: DANI, tech_name: null, amount_cents: 5000 }),
      row(2, { tech_id: EVE, tech_name: null, amount_cents: 2500 }),
    ];
    const { exportJobs, sheet } = setup(rows);

    await exportJobs({});

    // Same word: ordered by tech id (DANI before EVE).
    expect(sheet("Per tech").rows).toEqual([
      ["Removed person", 1, 1, 0, 50, 50],
      ["Removed person", 1, 1, 0, 25, 25],
    ]);
  });

  it('Given jobs with no tech id next to Dani\'s, when Olivia exports the list, then they still show on one "Unassigned" line, last', async () => {
    const rows = [
      row(1, { status: "new", tech_id: null, tech_name: null, amount_cents: null }),
      row(2, { tech_id: DANI, tech_name: null, amount_cents: 5000 }),
      row(3, { status: "canceled", tech_id: null, tech_name: null, amount_cents: null }),
    ];
    const { exportJobs, sheet } = setup(rows);

    await exportJobs({});

    const lines = sheet("Per tech").rows;
    expect(lines.map((line) => line[0])).toEqual(["Removed person", "Unassigned"]);
    expect(lines.at(-1)?.slice(0, 5)).toEqual(["Unassigned", 2, 0, 1, 0]);
  });
});

// B304: the instant export refuses more than EXPORT_INSTANT_MAX_JOBS; bigger lists go to the queue.
// Spec: agent-os/specs/2026-12-21-0230-instant-export-limit
describe("POST /v1/exports/jobs instant export limit (B304)", () => {
  const many = (count: number, more: Record<string, unknown> = {}) =>
    Array.from({ length: count }, (_, i) => row(i + 1, more));

  it("IL1. Given 2,001 matching jobs (`EXPORT_INSTANT_MAX_JOBS` + 1), when the owner posts `/v1/exports/jobs`, then the answer is 422 `export_too_large`, no file is built and the audit door is not called", async () => {
    const { exportJobs, spreadsheet, doorCalls, auditCalls } = setup(many(1000), {
      totalJobs: EXPORT_INSTANT_MAX_JOBS + 1,
    });

    const response = await exportJobs({ businessId: BUSINESS }, "oliveSolo");

    expect(response.status).toBe(422);
    expect((await errorOf(response)).code).toBe("export_too_large");
    expect(spreadsheet.built).toHaveLength(0);
    expect(doorCalls()).toHaveLength(0);
    expect(auditCalls()).toHaveLength(0);
  });

  it("IL2. Given exactly 2,000 matching jobs, when exported, then the file is built and the answer's `jobs` is 2,000", async () => {
    const { exportJobs, spreadsheet } = setup(many(EXPORT_INSTANT_MAX_JOBS));

    const response = await exportJobs({ businessId: BUSINESS }, "oliveSolo");

    expect(response.status).toBe(200);
    expect(((await response.json()) as JobsExport).jobs).toBe(2000);
    expect(spreadsheet.built).toHaveLength(1);
  });

  it("IL3. Given more than 2,000 matching jobs, when exported, then `searchJobs` is read once (the first page's totals) and no further page is read", async () => {
    const { exportJobs, searchCalls } = setup(many(3000));

    await exportJobs({ businessId: BUSINESS }, "oliveSolo");

    expect(searchCalls()).toHaveLength(1);
  });

  it("IL4. Given 1,500 jobs in business A and 1,500 in business B, when a person active in both exports with no `businessId`, then 422 `export_too_large` (the limit counts every business in the file, as before)", async () => {
    const rows = [
      ...many(1500),
      ...Array.from({ length: 1500 }, (_, i) => row(i + 1501, { business_id: SECOND_BUSINESS })),
    ];
    const { exportJobs, spreadsheet, doorCalls } = setup(rows);

    const response = await exportJobs({}, "olive");

    expect(response.status).toBe(422);
    expect((await errorOf(response)).code).toBe("export_too_large");
    expect(spreadsheet.built).toHaveLength(0);
    expect(doorCalls()).toHaveLength(0);
  });
});

describe("POST /v1/exports/jobs instant export limit permissions (B304)", () => {
  it("IL9. Given a tech with 2,001 jobs of their own matching, when they export, then 422 `export_too_large` and no audit row (one limit for everyone on the instant export)", async () => {
    // The database lists only the tech's own jobs for a caller without job.view_all.
    const rows = Array.from({ length: 1000 }, (_, i) => row(i + 1));
    const { exportJobs, spreadsheet, doorCalls, kept } = setup(rows, {
      totalJobs: EXPORT_INSTANT_MAX_JOBS + 1,
    });

    const response = await exportJobs({}, "mike");

    expect(response.status).toBe(422);
    expect((await errorOf(response)).code).toBe("export_too_large");
    expect(doorCalls()).toHaveLength(0);
    expect(kept).toEqual([]);
    expect(spreadsheet.built).toHaveLength(0);
  });

  it("IL10. Given a tech with 2,000 jobs of their own, when they export, then they get the file with only their own jobs (B27 rule unchanged)", async () => {
    const rows = Array.from({ length: EXPORT_INSTANT_MAX_JOBS }, (_, i) => row(i + 1));
    const { exportJobs, sheet, searchCalls, kept } = setup(rows);

    const response = await exportJobs({}, "mike");

    expect(response.status).toBe(200);
    expect(searchCalls().every((c) => c.userId === MIKE)).toBe(true);
    expect(sheet("Jobs").rows).toHaveLength(2000);
    expect(sheet("Jobs").rows.every((r) => r[4] === "Mike")).toBe(true);
    expect(kept).toEqual([{ userId: MIKE, businessId: BUSINESS, jobs: 2000 }]);
  });

  it("IL11. Given a user of business A, when they export with `businessId` of business B, then 404 `not_found` and no file (unchanged)", async () => {
    const { exportJobs, spreadsheet, doorCalls } = setup();

    const response = await exportJobs({ businessId: OTHER_BUSINESS }, "oliveSolo");

    expect(response.status).toBe(404);
    expect((await errorOf(response)).code).toBe("not_found");
    expect(spreadsheet.built).toHaveLength(0);
    expect(doorCalls()).toHaveLength(0);
  });
});

// Spec: agent-os/specs/2026-12-26-0900-tax-on-top/b721.md (B721).
describe("POST /v1/exports/jobs with tax", () => {
  const taxed = (n: number, more: Record<string, unknown> = {}) =>
    row(n, { amount_cents: 10000, tax_cents: 800, ...more });
  const untaxed = (n: number, more: Record<string, unknown> = {}) =>
    row(n, { amount_cents: 5000, tax_cents: 0, ...more });
  const canceled = (n: number) =>
    row(n, { status: "canceled", amount_cents: null, tax_cents: null, payment_method: null });
  const jobsColumns = [
    "Date",
    "Job type",
    "Customer",
    "Address",
    "Technician",
    "Status",
    "Payment",
    "Amount",
  ];

  it("R13. Given a taxed job in the list, when exported, then Jobs, Summary and Per tech have Tax and Total after Amount, adding up to the cent", async () => {
    // 8.25% of $30.00 is 247.5 cents, half a cent up.
    const rows = [
      taxed(1),
      row(2, { amount_cents: 3000, tax_cents: 248, tech_id: ANN, tech_name: "Ann" }),
      untaxed(3),
    ];
    const { exportJobs, sheet } = setup(rows);

    await exportJobs({});

    const [jobs, summary, perTech] = [sheet("Jobs"), sheet("Summary"), sheet("Per tech")];
    expect(jobs.columns).toEqual([...jobsColumns, "Tax", "Total"]);
    expect(summary.columns).toEqual(["Business", "Jobs", "Amount", "Tax", "Total"]);
    expect(summary.rows).toEqual([["Key Pro", 3, 180, 10.48, 190.48]]);
    expect(perTech.columns).toEqual([
      "Technician",
      "Jobs",
      "Done",
      "Canceled",
      "Amount",
      "Tax",
      "Total",
      "Average",
    ]);
    // The average stays before tax: $150 over 2 jobs.
    expect(perTech.rows).toEqual([
      ["Ann", 1, 1, 0, 30, 2.48, 32.48, 30],
      ["Mike", 2, 2, 0, 150, 8, 158, 75],
    ]);
    const sumOf = ({ columns, rows: lines }: typeof jobs, column: string) =>
      columnSum(lines, columns.indexOf(column));
    for (const one of [jobs, summary, perTech]) {
      expect(["Amount", "Tax", "Total"].map((column) => sumOf(one, column))).toEqual([
        18000, 1048, 19048,
      ]);
      expect(one.formats).toMatchObject({ Tax: "#,##0.00", Total: "#,##0.00" });
    }
  });

  it("R13. Given taxed jobs of two businesses, when exported, then Business stays the last column and each has its own tax", async () => {
    const { exportJobs, sheet } = setup([taxed(1), untaxed(2, { business_id: SECOND_BUSINESS })]);

    await exportJobs({});

    expect(sheet("Jobs").columns.slice(-4)).toEqual(["Amount", "Tax", "Total", "Business"]);
    expect(sheet("Jobs").rows.map((line) => line.slice(-4))).toEqual([
      [100, 8, 108, "Key Pro"],
      [50, 0, 50, "Bright Locks"],
    ]);
    expect(sheet("Summary").rows).toEqual([
      ["Key Pro", 1, 100, 8, 108],
      ["Bright Locks", 1, 50, 0, 50],
    ]);
    expect(sheet("Per tech").rows.map((line) => line.slice(-5))).toEqual([
      [100, 8, 108, 100, "Key Pro"],
      [50, 0, 50, 50, "Bright Locks"],
    ]);
  });

  it("R14. Given no taxed job, when exported, then the columns and cells of every sheet are exactly today's, also when the database answers tax 0", async () => {
    const before = setup([
      row(1),
      row(2, { status: "canceled", amount_cents: null, payment_method: null }),
    ]);
    const now = setup([row(1, { tax_cents: 0 }), canceled(2)]);

    await before.exportJobs({});
    await now.exportJobs({});

    expect(now.sheet("Jobs").columns).toEqual(jobsColumns);
    expect(now.spreadsheet.built).toEqual(before.spreadsheet.built);
  });

  it("R16. Given a file with a taxed, an untaxed and a canceled job, when exported, then the cells are 8 and 108, 0 and the amount, empty and empty", async () => {
    const { exportJobs, sheet } = setup([taxed(1), untaxed(2), canceled(3)]);

    await exportJobs({});

    const { columns, rows } = sheet("Jobs");
    const cells = ["Amount", "Tax", "Total"].map((column) => columns.indexOf(column));
    expect(rows.map((line) => cells.map((at) => line[at]))).toEqual([
      [100, 8, 108],
      [50, 0, 50],
      [null, null, null],
    ]);
  });
});
