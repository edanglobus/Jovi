// B27 acceptance, phone side: the logic the Month detail screen and the Export button call.
// The API decides the list and the file; this builds the asks, the words and the states.
// Spec: agent-os/specs/2026-12-15-0200-history-export
import type {
  JobListItem,
  JobSearchPage,
  JobSearchRow,
  JobsExport,
  MonthInsights,
} from "@jovi/shared";
import { PRODUCT_NAME, XLSX_MIME_TYPE } from "@jovi/shared";
import { describe, expect, it, vi } from "vitest";
import {
  defaultHistoryFilters,
  exportButtonOn,
  exportFileName,
  exportRequest,
  exportState,
  filterCountLabel,
  filterCountQuery,
  historyHeader,
  historyQuery,
  historyRow,
  historyState,
  historyTiles,
  nextHistoryCursor,
  resetHistoryFilters,
  runExport,
  shareExport,
} from "./history";

const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";

const item = (parts: Partial<JobSearchRow> = {}): JobSearchRow => ({
  id: "0193b6a0-7c00-7000-8000-000000000101",
  businessId: BUSINESS,
  number: 1001,
  status: "done",
  urgent: false,
  jobType: { name: "Car lockout", icon: "car" },
  customerId: "0193b6a0-7c00-7000-8000-0000000000d1",
  customerName: "Maria Lopez",
  address: "2100 Ross Ave",
  techId: "0193b6a0-7c00-7000-8000-0000000000a1",
  techName: "Mike",
  start: "2026-11-14T18:00:00.000Z",
  closedAt: "2026-11-14T19:00:00.000Z",
  amountCents: 18000,
  paymentMethod: "cash",
  unpaidInvoice: null,
  quotedPriceCents: null,
  notes: null,
  ...parts,
});

const page = (parts: Partial<JobSearchPage> = {}): JobSearchPage => ({
  items: [item()],
  nextCursor: null,
  totals: [{ businessId: BUSINESS, jobs: 142, amountCents: 1842000, unpaidCents: 0 }],
  ...parts,
});

const ctx = { businessId: BUSINESS, month: "2026-11", timeZone: "America/Chicago" };

describe("historyQuery", () => {
  it("given month 2026-11 and business time zone America/Chicago, when the screen loads, then it asks searchJobs with from 2026-11-01T05:00Z (daylight time) and to 2026-12-01T06:00Z (standard time) and statuses done and canceled", () => {
    const filters = defaultHistoryFilters();

    const body = historyQuery(ctx, filters);

    expect(body).toMatchObject({
      businessId: BUSINESS,
      from: "2026-11-01T05:00:00.000Z",
      to: "2026-12-01T06:00:00.000Z",
      statuses: ["done", "canceled"],
    });
  });

  it("given the Closed chip, when it is turned off, then the list asks every status", () => {
    const filters = { ...defaultHistoryFilters(), closed: false };

    const body = historyQuery(ctx, filters);

    expect(body.statuses).toBeUndefined();
  });

  it("given more pages, when the person scrolls to the end, then the next page loads with nextCursor", () => {
    const first = page({ nextCursor: "abc" });
    const last = page({ nextCursor: null });

    const body = historyQuery(ctx, defaultHistoryFilters(), nextHistoryCursor(first));

    expect(body.cursor).toBe("abc");
    expect(nextHistoryCursor(last)).toBeUndefined();
  });
});

describe("history list", () => {
  it('given the list answer, when shown, then the header reads "<N> jobs, newest first" from totals, and each row shows job type, customer, tech, day and amount', () => {
    const answer = page();

    const header = historyHeader(answer.totals);
    const row = historyRow(answer.items[0] as JobListItem, ctx.timeZone);

    expect(header).toBe("142 jobs, newest first");
    expect(row).toEqual({
      id: answer.items[0]?.id,
      title: "Car lockout #1001",
      subtitle: "Maria Lopez, Mike, Nov 14",
      amount: "$180",
    });
  });

  // Spec: agent-os/specs/2027-01-01-2030-qa-new-look
  it("Given a done job with tax on top, then its row says all the customer paid", () => {
    const taxed = { ...(page().items[0] as JobListItem), taxCents: 1_500 };
    expect(historyRow(taxed, ctx.timeZone).amount).toBe("$195");
  });

  it("Given the person's own job, then its row says Owned by you (B964)", () => {
    const own = { ...(page().items[0] as JobListItem), techId: "me" };
    expect(historyRow(own, ctx.timeZone, "me").subtitle).toContain("Owned by you");
    expect(historyRow(own, ctx.timeZone, "other").subtitle).not.toContain("Owned by you");
  });

  // Spec: agent-os/specs/2026-12-29-1700-close-not-paid (B933)
  it("Given a job closed as not paid, then its amount says so", () => {
    const notPaid = { amountCents: 16_000, taxBasisPoints: null, taxCents: 0, totalCents: 16_000 };
    const row = historyRow(
      { ...(page().items[0] as JobListItem), amountCents: null, notPaid },
      ctx.timeZone,
    );

    expect(row.amount).toBe("$160 not paid");
  });

  it("Given a job done before its planned day, then its row says both days (B627)", () => {
    const early = { ...(page().items[0] as JobListItem), plannedStart: "2026-11-17T18:00:00.000Z" };

    const row = historyRow(early, ctx.timeZone);

    expect(row.subtitle).toBe("Maria Lopez, Mike, Nov 14, Originally Nov 17");
  });
});

describe("history filter sheet", () => {
  it('given the filter sheet with Done and Cash picked, when it opens and changes, then "Show N jobs" shows the count for those filters, and Show applies them to the list', () => {
    const picked = {
      ...defaultHistoryFilters(),
      statuses: ["done" as const],
      methods: ["cash" as const],
    };

    const count = filterCountQuery(ctx, picked);
    const label = filterCountLabel(23);

    expect(count).toMatchObject({ statuses: ["done"], paymentMethods: ["cash"], limit: 1 });
    expect(label).toBe("Show 23 jobs");
    expect(historyQuery(ctx, picked)).toMatchObject({
      statuses: ["done"],
      paymentMethods: ["cash"],
    });
  });

  it("given picked filters, when Reset is pressed, then the sheet goes back to the screen's default filters", () => {
    const picked = {
      ...defaultHistoryFilters(),
      statuses: ["done" as const],
      methods: ["cash" as const],
    };

    const reset = resetHistoryFilters(picked);

    expect(reset).toEqual(defaultHistoryFilters());
  });
});

describe("historyState", () => {
  it('given no job in the month with the filters, when the screen loads, then it shows the Empty state "Nothing in this month" with Back to history', () => {
    const empty = page({ items: [], totals: [] });

    const state = historyState({ isPending: false, data: empty, errorCode: null, offline: false });

    expect(state).toBe("empty");
  });

  it("given the list fails or the phone is offline, when the screen loads, then it shows the Error or Offline state from the design", () => {
    const failed = historyState({
      isPending: false,
      data: undefined,
      errorCode: "x",
      offline: false,
    });
    const offline = historyState({
      isPending: false,
      data: undefined,
      errorCode: null,
      offline: true,
    });

    expect(failed).toBe("failed");
    expect(offline).toBe("offline");
  });
});

describe("export button", () => {
  it("given the list with filters, when the export button is pressed, then exportJobs gets exactly the screen's filters (month, statuses, payment)", () => {
    const picked = {
      ...defaultHistoryFilters(),
      statuses: ["done" as const],
      methods: ["cash" as const],
    };

    const body = exportRequest(ctx, picked);

    expect(body).toEqual({
      businessId: BUSINESS,
      from: "2026-11-01T05:00:00.000Z",
      to: "2026-12-01T06:00:00.000Z",
      statuses: ["done"],
      paymentMethods: ["cash"],
    });
  });

  it(`given the export answer, when it arrives, then the file "${PRODUCT_NAME} · Nov 2026 · 142 jobs.xlsx" is written to the cache and the system share sheet opens with the xlsx MIME type`, async () => {
    const answer: JobsExport = {
      fileBase64: "UEsDBA==",
      mimeType: XLSX_MIME_TYPE,
      jobs: 142,
      totals: [{ businessId: BUSINESS, jobs: 142, amountCents: 1842000 }],
    };
    const writeFile = vi.fn(async () => "file:///cache/Jovi.xlsx");
    const share = vi.fn(async () => undefined);

    await shareExport(answer, "2026-11", { writeFile, share });

    expect(exportFileName("2026-11", 142)).toBe(`${PRODUCT_NAME} · Nov 2026 · 142 jobs.xlsx`);
    expect(writeFile).toHaveBeenCalledWith(
      `${PRODUCT_NAME} · Nov 2026 · 142 jobs.xlsx`,
      "UEsDBA==",
    );
    expect(share).toHaveBeenCalledWith("file:///cache/Jovi.xlsx", XLSX_MIME_TYPE);
  });

  it("given an empty list, when the screen shows, then the export button is off", () => {
    const empty = page({ items: [], totals: [] });

    expect(exportButtonOn(empty)).toBe(false);
    expect(exportButtonOn(page())).toBe(true);
  });

  it.each([
    ["fails", "failed", new Error("export_failed"), { errorCode: "export_failed", offline: false }],
    [
      "phone is offline",
      "offline",
      new TypeError("Network request failed"),
      { errorCode: null, offline: true },
    ],
  ] as const)(
    "given the export %s, when exporting, then no file is written, no share sheet opens and the %s state shows",
    async (_, shown, error, run) => {
      const writeFile = vi.fn(async () => "file:///cache/Jovi.xlsx");
      const share = vi.fn(async () => undefined);

      await expect(
        runExport(() => Promise.reject(error), "2026-11", { writeFile, share }),
      ).rejects.toBe(error);

      expect(writeFile).not.toHaveBeenCalled();
      expect(share).not.toHaveBeenCalled();
      expect(exportState({ isPending: false, ...run })).toBe(shown);
    },
  );
});

describe("history tiles", () => {
  it("given a tech, when the month screen loads, then the tiles show Charged and You earned (no Profit), as B26", () => {
    const month = {
      timeZone: "America/Chicago",
      month: "2026-11",
      scope: "own",
      current: {
        revenueCents: 35000,
        jobsDone: 2,
        jobsCanceled: 1,
        averageCents: 17500,
        cancelRateBasisPoints: 3333,
        businessProfitCents: null,
        earningsCents: 13700,
      },
      previous: {
        revenueCents: 0,
        jobsDone: 0,
        jobsCanceled: 0,
        averageCents: null,
        cancelRateBasisPoints: null,
        businessProfitCents: null,
        earningsCents: 0,
      },
      myMonth: null,
    } satisfies MonthInsights;

    const tiles = historyTiles(month);

    expect(tiles.map((tile) => tile.label)).toEqual(["Charged", "You earned"]);
  });
});

// Spec: agent-os/specs/2026-12-15-1710-job-number-screens (Phone: history month detail, Permissions).
/** "#1042", built the same way in every job number test. */
const jobNumber = (n: number) => `#${n}`;

describe("history job number", () => {
  it("Given a canceled job in the month, then its row says Canceled, as it is no closed job", () => {
    const row = historyRow(item({ status: "canceled", amountCents: null }), ctx.timeZone);

    expect(row.subtitle).toBe("Maria Lopez, Mike, Nov 14, Canceled");
  });

  it('Given a closed job 1042 of type "AC service call", when the month detail lists it, then the row title is "AC service call #1042"', () => {
    const closed = item({ number: 1042, jobType: { name: "AC service call", icon: "wrench" } });

    const row = historyRow(closed, ctx.timeZone);

    expect(row.title).toBe(`AC service call ${jobNumber(1042)}`);
  });

  it("Given a tech, when their phone history lists jobs, then only their own jobs and numbers show (the API filters; the screen adds no other source)", () => {
    // The API answers a tech's own jobs only; the list is exactly the answer, one row per job.
    const own = page({
      items: [
        item({ id: "0193b6a0-7c00-7000-8000-000000000201", number: 1042 }),
        item({ id: "0193b6a0-7c00-7000-8000-000000000202", number: 1031 }),
      ],
    });

    const body = historyQuery(ctx, defaultHistoryFilters());
    const rows = own.items.map((one) => historyRow(one, ctx.timeZone));

    expect(body).not.toHaveProperty("techIds");
    expect(rows.map((row) => row.id)).toEqual(own.items.map((one) => one.id));
    expect(rows.map((row) => row.title)).toEqual([
      `Car lockout ${jobNumber(1042)}`,
      `Car lockout ${jobNumber(1031)}`,
    ]);
  });
});
