// Spec: agent-os/specs/2026-12-15-1520-monthly-archive-web (Months, Rows, Open a month). Page logic
// in plain .ts, tested in node. Assumed shape:
// - `archiveYear(search, years)`: the URL search (`year`: a year as number or string, or "all")
//   and the answer's `years` (numbers, newest first) give the pressed year: a number or "all"
// - `yearChips(years, pressed)`: `{ label, year, pressed }[]`, one per year then All time
//   (`year` "all")
// - `archiveRows(months, year)`: the answer's months (newest first) and the pressed year give
//   the rows shown, each `{ id, month, name, revenue, profit, jobs, average, settlement, vsPrev,
//   href }` (`average`: B210, agent-os/specs/2026-12-15-1630-archive-avg-ticket);
//   `settlement` is the answer's "open" or "closed", `href` the This month link
// B211 (agent-os/specs/2026-12-15-1700-archive-export), the export ask:
// - `archiveExportBody(businessId, year, timeZone)`: the `exportJobs` body (`JobFilters`) for a
//   year (its bounds in the business time zone) or "all" (no bounds)
// - `archiveFileName(year, jobs)`: the file name, from the `insights.fileName` words

import type { HistoryMonth, JobFilters } from "@jovi/shared";
import { PRODUCT_NAME } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import * as archive from "./archive";
import { type ArchiveYear, archiveRows, archiveYear, yearChips } from "./archive";

// Read through the module so the red step fails on the missing behavior, not on a type error.
const missing = (name: string) => () => {
  throw new Error(`archive.ts does not export ${name}`);
};
const archiveExportBody =
  ((archive as Record<string, unknown>).archiveExportBody as
    | ((businessId: string, year: ArchiveYear, timeZone: string) => JobFilters)
    | undefined) ?? missing("archiveExportBody");
const archiveFileName =
  ((archive as Record<string, unknown>).archiveFileName as
    | ((year: ArchiveYear, jobs: number) => string)
    | undefined) ?? missing("archiveFileName");

const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";

const month = (id: string, parts: Partial<HistoryMonth> = {}): HistoryMonth => ({
  month: id,
  revenueCents: 1500000,
  jobsDone: 120,
  averageCents: 12500,
  businessProfitCents: 800000,
  earningsCents: null,
  settlement: "closed",
  ...parts,
});

// Newest first, as the API answers: December 2026 back to November 2025 (design Monthly archive).
const MONTHS: HistoryMonth[] = [
  month("2026-12", { revenueCents: 600000, settlement: "open" }),
  month("2026-11", {
    revenueCents: 1842000,
    businessProfitCents: 987000,
    jobsDone: 142,
    averageCents: 12972,
  }),
  month("2026-10", { revenueCents: 1640000 }),
  month("2026-09", { revenueCents: 1480000 }),
  month("2026-08", { revenueCents: 1500000 }),
  month("2026-07"),
  month("2026-06"),
  month("2026-05"),
  month("2026-04"),
  month("2026-03"),
  month("2026-02"),
  month("2026-01", { revenueCents: 1100000 }),
  month("2025-12", { revenueCents: 1000000 }),
  month("2025-11", { revenueCents: 900000 }),
];
const YEARS = [2026, 2025];

const row = (rows: ReturnType<typeof archiveRows>, id: string) => {
  const found = rows.find((one) => one.month === id);
  if (!found) throw new Error(`no row ${id}`);
  return found;
};

describe("archive months", () => {
  it('Given `years` 2026 and 2025, when the chips show, then they read "2026", "2025", "All time" in that order', () => {
    const pressed = archiveYear({}, YEARS);

    const chips = yearChips(YEARS, pressed);

    expect(chips.map((chip) => chip.label)).toEqual(["2026", "2025", "All time"]);
  });

  it("Given no `year` in the URL search, or a year not in `years`, or a value that is not a year, when the page reads the search, then the newest year is pressed, or All time in the new look", () => {
    const searches = [
      {},
      { year: 2019 },
      { year: "2019" },
      { year: "soon" },
      { year: "20255" },
      { year: 2025.5 },
      { year: "" },
      { year: null },
    ];

    const pressed = searches.map((search) => archiveYear(search, YEARS));
    const pressedNew = searches.map((search) => archiveYear(search, YEARS, true));

    for (const [at, year] of pressed.entries())
      expect(year, JSON.stringify(searches[at])).toBe(2026);
    expect(new Set(pressedNew)).toEqual(new Set(["all"]));
  });

  it("Given `year=2025`, when the table shows, then only the 2025 months show, newest first as answered", () => {
    const year = archiveYear({ year: 2025 }, YEARS);

    const rows = archiveRows(MONTHS, year);

    expect(year).toBe(2025);
    expect(rows.map((one) => one.month)).toEqual(["2025-12", "2025-11"]);
  });

  it("Given `year=all`, when the table shows, then every month answered shows, newest first", () => {
    const year = archiveYear({ year: "all" }, YEARS);

    const rows = archiveRows(MONTHS, year);

    expect(year).toBe("all");
    expect(rows.map((one) => one.month)).toEqual(MONTHS.map((one) => one.month));
  });

  it("Given the owner presses the 2025 chip, when the URL changes, then `year` is 2025 and the chip shows pressed", () => {
    const fromNumber = archiveYear({ year: 2025 }, YEARS);
    const fromText = archiveYear({ year: "2025" }, YEARS);

    const chips = yearChips(YEARS, fromNumber);

    expect(fromNumber).toBe(2025);
    expect(fromText).toBe(2025);
    expect(chips.map((chip) => chip.pressed)).toEqual([false, true, false]);
  });
});

describe("archive rows", () => {
  it("Given months with imported jobs, then they are marked, and a profit nobody knows is said so, never $0 (B856)", () => {
    const rows = archiveRows(
      [
        month("2026-03", { importedJobs: 16, businessProfitCents: null }),
        month("2026-02", { importedJobs: 0 }),
        month("2026-01"),
      ],
      2026,
    );

    expect(rows.map((one) => one.isImported)).toEqual([true, false, false]);
    expect(rows.map((one) => one.profit)).toEqual(["Not known", "$8,000", "$8,000"]);
  });

  it('Given November 2026 with revenue 1842000, profit 987000 and 142 jobs, when its row shows, then it reads "November 2026", "$18,420", "$9,870", "142"', () => {
    const rows = archiveRows(MONTHS, 2026);

    const november = row(rows, "2026-11");

    expect(november.name).toBe("November 2026");
    expect(november.revenue).toBe("$18,420");
    expect(november.profit).toBe("$9,870");
    expect(november.jobs).toBe("142");
  });

  it("Given a month with `settlement` open, when its row shows, then it shows the Open pill; given closed, the Closed pill", () => {
    const rows = archiveRows(MONTHS, 2026);

    const open = row(rows, "2026-12");
    const closed = row(rows, "2026-11");

    expect(open.settlement).toBe("open");
    expect(closed.settlement).toBe("closed");
  });

  it('Given November revenue 1842000 and October 1640000, when November\'s row shows, then vs month before reads "↑ 12%"; given September 1480000 and August 1500000, September reads "↓ 1%"', () => {
    const rows = archiveRows(MONTHS, 2026);

    const november = row(rows, "2026-11");
    const september = row(rows, "2026-09");

    expect(november.vsPrev).toBe("↑ 12%");
    expect(september.vsPrev).toBe("↓ 1%");
  });

  it("Given January 2026 shown under the 2026 chip and December 2025 in the answer, when January's row shows, then vs month before compares with December 2025", () => {
    const rows = archiveRows(MONTHS, 2026);

    const january = row(rows, "2026-01");

    expect(rows.map((one) => one.month)).not.toContain("2025-12");
    expect(january.vsPrev).toBe("↑ 10%");
  });

  it('Given the oldest month, or a month whose month before has revenue 0, when its row shows, then vs month before reads "—"; given the same revenue as the month before, it reads "Same"', () => {
    const months = [
      month("2026-03", { revenueCents: 500000 }),
      month("2026-02", { revenueCents: 0 }),
      month("2026-01", { revenueCents: 700000 }),
      month("2025-12", { revenueCents: 700000 }),
    ];

    const rows = archiveRows(months, "all");

    expect(row(rows, "2025-12").vsPrev).toBe("—");
    expect(row(rows, "2026-03").vsPrev).toBe("—");
    expect(row(rows, "2026-01").vsPrev).toBe("Same");
  });

  it('Given a month with no jobs, when its row shows, then it reads "$0" and "0", not an empty state', () => {
    const months = [
      month("2026-12", {
        revenueCents: 0,
        businessProfitCents: 0,
        jobsDone: 0,
        averageCents: null,
      }),
    ];

    const rows = archiveRows(months, 2026);

    expect(rows).toHaveLength(1);
    expect(row(rows, "2026-12")).toMatchObject({ revenue: "$0", profit: "$0", jobs: "0" });
  });
});

describe("archive avg. ticket", () => {
  it('Given November 2026 with `averageCents` 12972, when its row shows, then Average job reads "$130"', () => {
    const rows = archiveRows(MONTHS, 2026);

    const november = row(rows, "2026-11");

    expect(november.average).toBe("$130");
  });

  it('Given a month with `averageCents` null, when its row shows, then Average job reads "—"', () => {
    const months = [month("2026-12", { revenueCents: 0, jobsDone: 0, averageCents: null })];

    const rows = archiveRows(months, 2026);

    expect(row(rows, "2026-12").average).toBe("—");
  });
});

describe("archive open a month", () => {
  it("Given the row of November 2026, when it is clicked, then `/insights?month=2026-11` opens", () => {
    const rows = archiveRows(MONTHS, 2026);

    const november = row(rows, "2026-11");

    expect(november.href).toBe("/insights?month=2026-11");
  });
});

describe("archive export ask", () => {
  it("Given business time zone America/New_York and the 2026 chip pressed, when the owner exports, then `exportJobs` gets the business id, from `2026-01-01T05:00:00.000Z`, to `2027-01-01T05:00:00.000Z` and statuses done and canceled, and nothing else", () => {
    const year = archiveYear({ year: 2026 }, YEARS);

    const body = archiveExportBody(BUSINESS, year, "America/New_York");

    expect(body).toEqual({
      businessId: BUSINESS,
      from: "2026-01-01T05:00:00.000Z",
      to: "2027-01-01T05:00:00.000Z",
      statuses: ["done", "canceled"],
    });
  });

  it("Given the All time chip pressed, when the owner exports, then `exportJobs` gets the business id and statuses done and canceled, with no from or to", () => {
    const year = archiveYear({ year: "all" }, YEARS);

    const body = archiveExportBody(BUSINESS, year, "America/New_York");

    expect(body).toEqual({ businessId: BUSINESS, statuses: ["done", "canceled"] });
  });

  it(`Given the export answers 1204 jobs for 2026, when the file downloads, then it is named "${PRODUCT_NAME} · 2026 · 1,204 jobs.xlsx" with the answered MIME type and bytes; given All time and 1 job, "${PRODUCT_NAME} · All time · 1 job.xlsx"`, () => {
    const year = archiveYear({ year: 2026 }, YEARS);

    const named = archiveFileName(year, 1204);
    const allTime = archiveFileName("all", 1);

    expect(named).toBe(`${PRODUCT_NAME} · 2026 · 1,204 jobs.xlsx`);
    expect(allTime).toBe(`${PRODUCT_NAME} · All time · 1 job.xlsx`);
  });
});

// B215 (agent-os/specs/2026-12-15-1710-history-empty-state), the rule. Assumed shape:
// - `archiveEmpty(months)`: true when the answer has no months or no month has `jobsDone` above 0
const archiveEmpty =
  ((archive as Record<string, unknown>).archiveEmpty as
    | ((months: HistoryMonth[]) => boolean)
    | undefined) ?? missing("archiveEmpty");

describe("archive empty rule", () => {
  it("Given the answer has no months, when the page decides, then it is empty", () => {
    const months: HistoryMonth[] = [];

    const empty = archiveEmpty(months);

    expect(empty).toBe(true);
  });

  it("Given every month answered has 0 jobs, when the page decides, then it is empty", () => {
    const zero = { revenueCents: 0, businessProfitCents: 0, jobsDone: 0, averageCents: null };
    const months = [month("2026-12", zero), month("2026-11", zero)];

    const empty = archiveEmpty(months);

    expect(empty).toBe(true);
  });

  it("Given one month answered has 1 job, when the page decides, then it is not empty", () => {
    const zero = { revenueCents: 0, businessProfitCents: 0, jobsDone: 0, averageCents: null };
    const months = [
      month("2026-12", zero),
      month("2026-11", { revenueCents: 12500, jobsDone: 1 }),
      month("2026-10", zero),
    ];

    const empty = archiveEmpty(months);

    expect(empty).toBe(false);
  });
});
