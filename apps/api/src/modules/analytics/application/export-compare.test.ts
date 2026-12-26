// B239 acceptance, API side, module test: the compare export with fakes for the month numbers,
// the jobs module's list, the time zone, the spreadsheet and the audit log.
// Spec: agent-os/specs/2026-12-18-2130-compare-export
//
// Doors the builder must match:
// - `exportCompare(deps)(userId, { businessId, month, with })` from `./export-compare`, deps
//   `{ months: MonthNumbersRepo, searchJobs: JobListPort, timeZones: TimeZoneRepo, sheets:
//   SheetPort, exportAudit: ExportAuditRepo }`, answering a Result: ok with the `CompareExport` answer, or an
//   error ("export_too_large", "not_found", "permission_denied"). A month read with scope `own`
//   may also throw; either way no file and no audit row
// - each month's jobs are read through `searchJobs` with `businessId`, the month's bounds in the
//   business time zone (`from`, `to` on the job's start) and statuses done and canceled
// - sheets in order: "Summary", "Jobs <Mon yyyy>" of `month`, "Jobs <Mon yyyy>" of `with`
// - audit (B268): one `exportAudit.recordCompareExport(userId, businessId, jobs)`, the export's own
//   door (spec 2026-12-19-0230-export-audit-doors), only the count
import {
  EXPORT_MAX_JOBS,
  type JobListItem,
  type JobSearch,
  type MonthInsights,
  type MonthNumbers,
  XLSX_MIME_TYPE,
} from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { exportCompare } from "./export-compare";
import type {
  ExportAuditRepo,
  JobListPort,
  MonthNumbersRepo,
  SheetCell,
  SheetPort,
  TimeZoneRepo,
} from "./ports";

const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const MIKE = "0193b6a0-7c00-7000-8000-0000000000a1";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const OTHER_BUSINESS = "0193b6a0-7c00-7000-8000-00000000000b";
const CUSTOMER = "0193b6a0-7c00-7000-8000-0000000000d1";
const CHICAGO = "America/Chicago";
const MONEY_FORMAT = "#,##0.00";
const jobId = (n: number) => `0193b6a0-7c00-7000-8000-${String(n).padStart(12, "1")}`;

const numbers = (parts: Partial<MonthNumbers> = {}): MonthNumbers => ({
  revenueCents: 1842000,
  jobsDone: 142,
  jobsCanceled: 6,
  averageCents: 12972,
  cancelRateBasisPoints: 420,
  businessProfitCents: 987000,
  earningsCents: null,
  ...parts,
});

// Design Compare periods: November 2025.
const LAST_YEAR: Partial<MonthNumbers> = {
  revenueCents: 1295000,
  businessProfitCents: 661000,
  jobsDone: 104,
  jobsCanceled: 7,
  averageCents: 12500,
  cancelRateBasisPoints: 590,
};

const job = (n: number, more: Partial<JobListItem> = {}): JobListItem => ({
  id: jobId(n),
  businessId: BUSINESS,
  number: 1000 + n,
  status: "done",
  urgent: false,
  jobType: { name: "Car lockout", icon: "car" },
  customerId: CUSTOMER,
  customerName: `Customer ${n}`,
  address: `${n} Ross Ave`,
  techId: MIKE,
  techName: "Mike",
  start: "2026-11-20T18:00:00.000Z",
  closedAt: "2026-11-20T19:00:00.000Z",
  amountCents: 5000,
  paymentMethod: "cash",
  unpaidInvoice: null,
  ...more,
});

type Options = {
  jobs?: JobListItem[];
  /** Month numbers by business, then month. */
  months?: Record<string, Record<string, Partial<MonthNumbers>>>;
  scope?: MonthInsights["scope"];
  /** Job count the list's totals claim for a month's read (yyyy-mm of `from` in the zone). */
  claimed?: Record<string, number>;
};

const monthOfStart = (from: string) => {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: CHICAGO,
    year: "numeric",
    month: "2-digit",
  }).formatToParts(new Date(from));
  const part = (type: string) => parts.find((p) => p.type === type)?.value;
  return `${part("year")}-${part("month")}`;
};

/** The list's rule for one read: business, statuses and start in [from, to), newest first. */
const matchingJobs = (jobs: JobListItem[], input: JobSearch) =>
  jobs
    .filter((one) => input.businessId === undefined || one.businessId === input.businessId)
    .filter((one) => input.statuses === undefined || input.statuses.includes(one.status))
    .filter((one) => input.from === undefined || Date.parse(one.start) >= Date.parse(input.from))
    .filter((one) => input.to === undefined || Date.parse(one.start) < Date.parse(input.to))
    .sort((a, b) => Date.parse(b.start) - Date.parse(a.start));

/** One line per business: every matching job and the done amount; `claimed` overrides the count. */
function totalsOf(matching: JobListItem[], businessId: string | undefined, claimed?: number) {
  const byBusiness = new Map<string, { jobs: number; amountCents: number; unpaidCents: number }>();
  for (const one of matching) {
    const line = byBusiness.get(one.businessId) ?? { jobs: 0, amountCents: 0, unpaidCents: 0 };
    line.jobs += 1;
    if (one.status === "done") line.amountCents += one.amountCents ?? 0;
    byBusiness.set(one.businessId, line);
  }
  if (claimed !== undefined && businessId !== undefined) {
    const line = byBusiness.get(businessId) ?? { jobs: 0, amountCents: 0, unpaidCents: 0 };
    byBusiness.set(businessId, { ...line, jobs: claimed });
  }
  return [...byBusiness].map(([id, line]) => ({ businessId: id, ...line }));
}

function setup(options: Options = {}) {
  const jobs = options.jobs ?? [];
  const searched: JobSearch[] = [];
  const written: {
    name: string;
    columns: string[];
    rows: SheetCell[][];
    formats?: Record<string, string>;
  }[][] = [];
  const audited: { userId: string; businessId: string; jobs: number }[] = [];

  const months: MonthNumbersRepo = {
    read: async (_userId, businessId, month): Promise<MonthInsights> => ({
      timeZone: CHICAGO,
      month: month ?? "2026-12",
      scope: options.scope ?? "business",
      current: numbers(options.months?.[businessId]?.[month ?? "2026-12"] ?? {}),
      previous: numbers(),
      myMonth: null,
    }),
  };

  // The jobs module's list: one business, statuses, start in [from, to), newest first, paged.
  const searchJobs: JobListPort = async (_userId, input) => {
    searched.push(input);
    const matching = matchingJobs(jobs, input);
    const at = input.cursor === undefined ? 0 : Number(input.cursor);
    const next = at + input.limit < matching.length ? String(at + input.limit) : null;
    const claimed =
      input.from === undefined ? undefined : options.claimed?.[monthOfStart(input.from)];
    return {
      ok: true,
      value: {
        items: matching.slice(at, at + input.limit),
        nextCursor: next,
        totals: totalsOf(matching, input.businessId, claimed),
      },
    };
  };

  const timeZones: TimeZoneRepo = { read: async () => CHICAGO };
  const sheets: SheetPort = {
    write: async (workbook) => {
      written.push(structuredClone(workbook.sheets));
      return new Uint8Array([0x50, 0x4b, 0x03, 0x04]);
    },
  };
  const exportAudit: ExportAuditRepo = {
    recordJobsExport: async () => {
      throw new Error("the compare export records through its own door");
    },
    recordCompareExport: async (userId, businessId, jobs) => {
      audited.push({ userId, businessId, jobs });
    },
  };

  const deps = { months, searchJobs, timeZones, sheets, exportAudit };
  const run = (month = "2026-11", other = "2025-11", businessId = BUSINESS) =>
    exportCompare(deps)(OLIVE, { businessId, month, with: other });
  const sheet = (name: string) => {
    const found = written.at(-1)?.find((one) => one.name === name);
    if (!found) throw new Error(`no ${name} sheet was built`);
    return found;
  };
  return { run, searched, written, audited, sheet };
}

/** Both months of the design, each with done and canceled jobs. */
const novemberJobs = () => [
  job(1, { start: "2026-11-20T18:00:00.000Z", amountCents: 30025 }),
  job(2, {
    start: "2026-11-10T18:00:00.000Z",
    status: "canceled",
    amountCents: null,
    paymentMethod: null,
  }),
  job(3, { start: "2025-11-21T18:00:00.000Z", amountCents: 12000 }),
  job(4, {
    start: "2025-11-11T18:00:00.000Z",
    status: "canceled",
    amountCents: null,
    paymentMethod: null,
  }),
];

const designMonths = { [BUSINESS]: { "2026-11": {}, "2025-11": LAST_YEAR } };

/** A promise's Result, or the thrown error as a failed one. */
const outcomeOf = (promise: Promise<unknown>) =>
  promise.then(
    (value) => value as { ok: boolean },
    (error: unknown) => ({ ok: false, thrown: error }),
  );

const empty = [null, ""];

describe("exportCompare file", () => {
  it('CE1. given months 2026-11 and 2025-11 with jobs, when the compare export is asked, then the file has three sheets in order: "Summary", "Jobs Nov 2026", "Jobs Nov 2025"', async () => {
    const { run, written } = setup({ jobs: novemberJobs(), months: designMonths });

    const result = await run();

    expect(result.ok).toBe(true);
    expect(written).toHaveLength(1);
    expect(written[0]?.map((one) => one.name)).toEqual([
      "Summary",
      "Jobs Nov 2026",
      "Jobs Nov 2025",
    ]);
  });

  it('CE2. given both months\' numbers, when the Summary sheet is built, then it has columns Month, Revenue, Business profit, Jobs, Avg. ticket, Cancel rate (%) and rows "Nov 2026", "Nov 2025", "Difference", each month\'s values equal to getMonthInsights for that month (money in dollars with the money format, 420 basis points as 4.2)', async () => {
    const { run, sheet } = setup({ jobs: novemberJobs(), months: designMonths });

    await run();

    const summary = sheet("Summary");
    expect(summary.columns).toEqual([
      "Month",
      "Revenue",
      "Business profit",
      "Jobs",
      "Avg. ticket",
      "Cancel rate (%)",
    ]);
    expect(summary.rows.map((line) => line[0])).toEqual(["Nov 2026", "Nov 2025", "Difference"]);
    expect(summary.rows[0]).toEqual(["Nov 2026", 18420, 9870, 142, 129.72, 4.2]);
    expect(summary.rows[1]).toEqual(["Nov 2025", 12950, 6610, 104, 125, 5.9]);
    expect(summary.formats).toMatchObject({
      Revenue: MONEY_FORMAT,
      "Business profit": MONEY_FORMAT,
      "Avg. ticket": MONEY_FORMAT,
    });
  });

  it("CE3. given revenue $18,420 vs $12,950, jobs 142 vs 104 and cancel rate 4.2% vs 5.9%, when the Summary is built, then the Difference row reads 5470, 38 and -1.7 (A minus B in each column's unit)", async () => {
    const { run, sheet } = setup({ jobs: novemberJobs(), months: designMonths });

    await run();

    const difference = sheet("Summary").rows[2];
    expect(difference?.[0]).toBe("Difference");
    expect(difference?.[1]).toBe(5470);
    expect(difference?.[2]).toBe(3260);
    expect(difference?.[3]).toBe(38);
    expect(difference?.[4]).toBe(4.72);
    expect(difference?.[5]).toBe(-1.7);
  });

  it("CE4. given a month with no done or closed job (average and cancel rate null), when the Summary is built, then those cells are empty and so are their Difference cells", async () => {
    const quiet: Partial<MonthNumbers> = {
      revenueCents: 0,
      businessProfitCents: 0,
      jobsDone: 0,
      jobsCanceled: 0,
      averageCents: null,
      cancelRateBasisPoints: null,
    };
    const { run, sheet } = setup({
      jobs: novemberJobs(),
      months: { [BUSINESS]: { "2026-11": {}, "2025-11": quiet } },
    });

    await run();

    const [, monthB, difference] = sheet("Summary").rows;
    expect(monthB?.slice(0, 4)).toEqual(["Nov 2025", 0, 0, 0]);
    expect(empty).toContain(monthB?.[4]);
    expect(empty).toContain(monthB?.[5]);
    expect(difference?.slice(0, 4)).toEqual(["Difference", 18420, 9870, 142]);
    expect(empty).toContain(difference?.[4]);
    expect(empty).toContain(difference?.[5]);
  });

  it("CE5. given done and canceled jobs in each month and an open job, when the export is built, then each jobs sheet holds exactly that month's done and canceled jobs in the jobs export's columns and order, and the open job is in neither", async () => {
    const open = job(9, {
      start: "2026-11-15T18:00:00.000Z",
      status: "accepted",
      closedAt: null,
      amountCents: null,
      paymentMethod: null,
    });
    const { run, sheet, searched } = setup({
      jobs: [...novemberJobs(), open],
      months: designMonths,
    });

    await run();

    const columns = [
      "Date",
      "Job type",
      "Customer",
      "Address",
      "Technician",
      "Status",
      "Payment",
      "Amount",
    ];
    expect(sheet("Jobs Nov 2026").columns).toEqual(columns);
    expect(sheet("Jobs Nov 2025").columns).toEqual(columns);
    expect(sheet("Jobs Nov 2026").rows).toEqual([
      [
        "2026-11-20 12:00",
        "Car lockout",
        "Customer 1",
        "1 Ross Ave",
        "Mike",
        "Done",
        "Cash",
        300.25,
      ],
      [
        "2026-11-10 12:00",
        "Car lockout",
        "Customer 2",
        "2 Ross Ave",
        "Mike",
        "Canceled",
        null,
        null,
      ],
    ]);
    expect(sheet("Jobs Nov 2025").rows.map((line) => line[2])).toEqual([
      "Customer 3",
      "Customer 4",
    ]);
    expect(JSON.stringify([sheet("Jobs Nov 2026"), sheet("Jobs Nov 2025")])).not.toContain(
      "Customer 9",
    );
    for (const asked of searched) {
      expect(asked.businessId).toBe(BUSINESS);
      expect([...(asked.statuses ?? [])].sort()).toEqual(["canceled", "done"]);
    }
  });

  it("CE6. given a job closed at 23:30 on the 31st in the business time zone, when that month is exported, then the job is in that month's sheet, not the next", async () => {
    // 2026-10-31 23:00 to 23:30 in Chicago (CDT) is 2026-11-01 04:00 to 04:30 UTC.
    const late = job(5, {
      start: "2026-11-01T04:00:00.000Z",
      closedAt: "2026-11-01T04:30:00.000Z",
    });
    const { run, sheet } = setup({ jobs: [late] });

    const result = await run("2026-10", "2026-11");

    expect(result.ok).toBe(true);
    expect(sheet("Jobs Oct 2026").rows.map((line) => line[2])).toEqual(["Customer 5"]);
    expect(sheet("Jobs Oct 2026").rows[0]?.[0]).toBe("2026-10-31 23:00");
    expect(sheet("Jobs Nov 2026").rows).toEqual([]);
  });

  it("CE7. given the export is answered, then jobs is the number of rows in both jobs sheets, totals is one line for the business with those jobs and their done amount, and month and with echo the body", async () => {
    const { run, sheet } = setup({ jobs: novemberJobs(), months: designMonths });

    const result = await run();

    if (!result.ok) throw new Error("the export failed");
    const rows = sheet("Jobs Nov 2026").rows.length + sheet("Jobs Nov 2025").rows.length;
    expect(result.value.jobs).toBe(4);
    expect(result.value.jobs).toBe(rows);
    expect(result.value.totals).toEqual([{ businessId: BUSINESS, jobs: 4, amountCents: 42025 }]);
    expect(result.value.month).toBe("2026-11");
    expect(result.value.with).toBe("2025-11");
    expect(result.value.mimeType).toBe(XLSX_MIME_TYPE);
    expect(result.value.fileBase64).toBe("UEsDBA==");
  });

  it("CE8. given an export, when it is answered, then one export.run audit row is written with only the job count, no names or amounts", async () => {
    const { run, audited } = setup({ jobs: novemberJobs(), months: designMonths });

    await run();

    expect(audited).toHaveLength(1);
    expect(audited[0]).toEqual({ userId: OLIVE, businessId: BUSINESS, jobs: 4 });
    expect(JSON.stringify(audited)).not.toMatch(/Customer|Ross Ave|Mike|300\.25|30025/);
  });

  it("CE9. given the two months hold more than EXPORT_MAX_JOBS jobs together, when the export is asked, then the answer is export_too_large and no file and no audit row", async () => {
    const { run, written, audited } = setup({
      jobs: novemberJobs(),
      months: designMonths,
      claimed: { "2026-11": EXPORT_MAX_JOBS - 1, "2025-11": 2 },
    });

    const result = await outcomeOf(run());

    expect(result).toMatchObject({ ok: false, error: "export_too_large" });
    expect(written).toEqual([]);
    expect(audited).toEqual([]);
  });

  it("CE9. given the two months hold exactly EXPORT_MAX_JOBS jobs together, when the export is asked, then the file is built", async () => {
    const { run, written } = setup({
      jobs: novemberJobs(),
      months: designMonths,
      claimed: { "2026-11": EXPORT_MAX_JOBS - 2, "2025-11": 2 },
    });

    const result = await outcomeOf(run());

    expect(result.ok).toBe(true);
    expect(written).toHaveLength(1);
  });
});

// Spec: agent-os/specs/2026-12-21-0230-instant-export-limit (B304)
describe("exportCompare keeps EXPORT_MAX_JOBS (B304)", () => {
  it("IL7. Given two months holding 2,480 jobs together, when the compare export is asked, then the file is built (compare keeps `EXPORT_MAX_JOBS`)", async () => {
    const { run, written, audited } = setup({
      jobs: novemberJobs(),
      months: designMonths,
      claimed: { "2026-11": 2000, "2025-11": 480 },
    });

    const result = await outcomeOf(run());

    expect(result.ok).toBe(true);
    expect(written).toHaveLength(1);
    expect(audited).toHaveLength(1);
  });
});

describe("exportCompare permissions", () => {
  it("CE22. given businesses A and B with jobs in the same months, when A's compare export is built, then no sheet holds B's jobs or numbers", async () => {
    const theirs = [
      job(7, { businessId: OTHER_BUSINESS, customerName: "Their customer", amountCents: 99900 }),
      job(8, {
        businessId: OTHER_BUSINESS,
        start: "2025-11-12T18:00:00.000Z",
        customerName: "Their customer",
      }),
    ];
    const { run, written, sheet } = setup({
      jobs: [...novemberJobs(), ...theirs],
      months: {
        ...designMonths,
        [OTHER_BUSINESS]: {
          "2026-11": { revenueCents: 7777700 },
          "2025-11": { revenueCents: 6666600 },
        },
      },
    });

    const result = await run();

    if (!result.ok) throw new Error("the export failed");
    const file = JSON.stringify(written);
    expect(file).not.toContain("Their customer");
    expect(file).not.toContain(OTHER_BUSINESS);
    expect(file).not.toMatch(/77777|66666|999/);
    expect(sheet("Summary").rows[0]?.[1]).toBe(18420);
    expect(result.value.totals.map((line) => line.businessId)).toEqual([BUSINESS]);
  });

  it("CE23. given an owner whose analytics.view_all was removed after the token was issued (the month read answers scope own), when they ask exportCompare, then they get permission_denied and no file", async () => {
    const { run, written, audited } = setup({
      jobs: novemberJobs(),
      months: designMonths,
      scope: "own",
    });

    const result = await outcomeOf(run());

    expect(result.ok).toBe(false);
    if ("error" in result) expect(result.error).toBe("permission_denied");
    expect(written).toEqual([]);
    expect(audited).toEqual([]);
  });
});

// Spec: agent-os/specs/2026-12-26-0900-tax-on-top/b721.md (B721).
describe("exportCompare with tax", () => {
  it("R15. Given a compare where only one month has tax, when it is built, then both Jobs sheets have the columns and Revenue stays before tax", async () => {
    const jobs = [
      job(1, { amountCents: 10000, taxCents: 800 }),
      job(2, { start: "2025-11-21T18:00:00.000Z", amountCents: 12000, taxCents: 0 }),
    ];
    const { run, sheet } = setup({
      jobs,
      months: { [BUSINESS]: { "2026-11": { revenueCents: 10000 }, "2025-11": LAST_YEAR } },
    });

    await run();

    const [taxed, plain] = [sheet("Jobs Nov 2026"), sheet("Jobs Nov 2025")];
    expect(taxed.columns.slice(-3)).toEqual(["Amount", "Tax", "Total"]);
    expect(plain.columns).toEqual(taxed.columns);
    expect(taxed.rows.map((line) => line.slice(-3))).toEqual([[100, 8, 108]]);
    expect(plain.rows.map((line) => line.slice(-3))).toEqual([[120, 0, 120]]);
    expect(sheet("Summary").rows[0]?.slice(0, 2)).toEqual(["Nov 2026", 100]);
  });

  it("R14. Given no taxed job in either month, when the compare is built, then every sheet is exactly today's", async () => {
    const before = setup({ jobs: novemberJobs(), months: designMonths });
    const now = setup({
      jobs: novemberJobs().map((one) => ({ ...one, taxCents: one.status === "done" ? 0 : null })),
      months: designMonths,
    });

    await before.run();
    await now.run();

    expect(now.written).toEqual(before.written);
  });
});
