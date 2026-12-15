// Spec: agent-os/specs/2026-12-15-1125-month-breakdowns (Web cards, Web states). This month's
// Highlights row and the 6-month revenue, Profit by job type and By technician cards, through
// InsightsPanel (the page without hooks) with renderToString.
// Assumed props on InsightsPanel: `breakdowns: MonthBreakdowns | undefined`,
// `breakdownsView: "none" | "loading" | "error" | "ready"` and `onRetryBreakdowns`.
// Assumed markup: the Highlights row has aria-label="Highlights"; a loading card has
// data-skeleton="card"; a bar's title attribute is its amount; one-line texts are cut with CSS
// (`white-space: nowrap`, `text-overflow: ellipsis`).
import {
  DAY_HOURS,
  type MonthBreakdowns,
  type MonthInsights,
  type MonthNumbers,
  WEEKDAYS,
} from "@jovi/shared";
import type { ComponentProps } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { InsightsPanel } from "..";

type PanelProps = ComponentProps<typeof InsightsPanel>;

const DANI = "0193b6a0-7c00-7000-8000-0000000000a3";
const AC_SERVICE = "0193b6a0-7c00-7000-8000-0000000000e1";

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

const november: MonthInsights = {
  timeZone: "America/Chicago",
  month: "2026-11",
  scope: "business",
  current: numbers(),
  previous: numbers({ revenueCents: 1644600 }),
  myMonth: null,
};

const breakdowns = (parts: Partial<MonthBreakdowns> = {}): MonthBreakdowns => ({
  timeZone: "America/Chicago",
  month: "2026-11",
  scope: "business",
  revenueByMonth: [
    { month: "2026-06", revenueCents: 0 },
    { month: "2026-07", revenueCents: 1210000 },
    { month: "2026-08", revenueCents: 1390000 },
    { month: "2026-09", revenueCents: 1550000 },
    { month: "2026-10", revenueCents: 1644600 },
    { month: "2026-11", revenueCents: 1842000 },
  ],
  bestMonth: "2026-11",
  profitByJobType: [
    { jobTypeId: AC_SERVICE, name: "AC service call", jobsDone: 54, profitCents: 421000 },
  ],
  byTech: [
    { techId: DANI, name: "Dani", jobsDone: 58, revenueCents: 754000 },
    { techId: null, name: null, jobsDone: 1, revenueCents: 1088000 },
  ],
  byPaymentMethod: [],
  byLeadSource: [],
  byWeekday: Array.from({ length: WEEKDAYS }, (_, weekday) => ({
    weekday,
    jobsDone: 0,
    revenueCents: 0,
  })),
  byHour: Array.from({ length: DAY_HOURS }, (_, hour) => ({ hour, jobsDone: 0, revenueCents: 0 })),
  highlights: [
    {
      kind: "top_job_type",
      jobTypeId: AC_SERVICE,
      name: "AC service call",
      profitCents: 421000,
      jobsDone: 54,
      shareBasisPoints: 3800,
    },
    {
      kind: "top_tech",
      techId: DANI,
      name: "Dani",
      revenueCents: 754000,
      jobsDone: 58,
      shareBasisPoints: 4100,
    },
    { kind: "best_month", month: "2026-11", revenueCents: 1842000 },
  ],
  ...parts,
});

const props = (overrides: Partial<PanelProps> = {}): PanelProps => ({
  month: november,
  state: "ready",
  choices: [],
  menuOpen: false,
  showExport: false,
  exporting: false,
  canExport: false,
  banner: null,
  onMenu: () => undefined,
  onPick: () => undefined,
  onExport: () => undefined,
  onRetryExport: () => undefined,
  onRetry: () => undefined,
  breakdowns: breakdowns(),
  breakdownsView: "ready",
  onRetryBreakdowns: () => undefined,
  ...overrides,
});

/** The page's words in order, tags dropped. */
const words = (html: string) =>
  html
    .replace(/<[^>]+>/g, " ")
    .replaceAll("&#x27;", "'")
    .replaceAll("&amp;", "&")
    .replace(/\s+/g, " ")
    .trim();

const page = (overrides: Partial<PanelProps> = {}) =>
  renderToString(<InsightsPanel {...props(overrides)} />);

describe("this month highlights", () => {
  it('Given three highlights, when This month shows, then a Highlights row above the tiles reads "AC service call was 38% of profit" / "$4,210 from 54 jobs", "Dani brought in 41% of revenue" / "$7,540 from 58 jobs" and "November is your best month in 6" / "$18,420 revenue"', () => {
    const html = page();

    const text = words(html);

    expect(html).toContain('aria-label="Highlights"');
    const lines = [
      "AC service call was 38% of profit",
      "$4,210 from 54 jobs",
      "Dani brought in 41% of revenue",
      "$7,540 from 58 jobs",
      "November is your best month in 6",
      "$18,420 revenue",
    ];
    const at = lines.map((line) => text.indexOf(line));
    expect(at.every((index) => index >= 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    // Above the tiles: every highlight before the Revenue tile's label.
    expect(Math.max(...at)).toBeLessThan(text.indexOf("Business profit"));
  });

  it("Given no highlights, when This month shows, then there is no Highlights row", () => {
    const html = page({ breakdowns: breakdowns({ highlights: [] }) });

    const text = words(html);

    expect(html).not.toContain('aria-label="Highlights"');
    expect(text).not.toContain("of profit");
    // The cards still show without highlights.
    expect(text).toContain("6-month revenue");
  });
});

describe("this month cards", () => {
  it('Given the trend June to November with bestMonth 2026-11, when the 6-month revenue card shows, then it reads "November is your best month", six bars labeled "Jun" to "Nov", November\'s bar titled with its amount', () => {
    const html = page({ breakdowns: breakdowns({ highlights: [] }) });

    const text = words(html);

    expect(text).toContain("6-month revenue");
    expect(text).toContain("November is your best month");
    expect(text).toMatch(/Jun Jul Aug Sep Oct Nov/);
    expect(html).toContain('title="$18,420"');
  });

  it("Given bestMonth null, when the card shows, then it has no subtitle", () => {
    const zeros = breakdowns().revenueByMonth.map((one) => ({ ...one, revenueCents: 0 }));
    const html = page({
      breakdowns: breakdowns({ revenueByMonth: zeros, bestMonth: null, highlights: [] }),
    });

    const text = words(html);

    expect(text).toContain("6-month revenue");
    expect(text).not.toContain("best month");
  });

  it('Given job types and tech lines, when Profit by job type and By technician show, then they read their subtitles, "AC service call" "$4,210", and "Dani" "58 jobs" "$7,540" and "Unassigned"', () => {
    const html = page({ breakdowns: breakdowns({ highlights: [] }) });

    const text = words(html);

    expect(text).toContain("Profit by job type");
    expect(text).toContain("After parts and tech share");
    expect(text).toMatch(/AC service call \$4,210/);
    expect(text).toContain("By technician");
    expect(text).toContain("Revenue from jobs each tech closed");
    expect(text).toMatch(/Dani 58 jobs \$7,540/);
    expect(text).toContain("Unassigned");
  });

  it('Given a very long name or amount, when a card shows, then it stays on one line cut with "…"', () => {
    const long = "Commercial master key system rekey with high security cylinders and more";
    const html = page({
      breakdowns: breakdowns({
        highlights: [],
        byTech: [{ techId: DANI, name: long, jobsDone: 58, revenueCents: 754000 }],
      }),
    });

    const element = new RegExp(`<[^>]*style="([^"]*)"[^>]*>${long}<`).exec(html);

    expect(element?.[1]).toMatch(/white-space:\s*nowrap/);
    expect(element?.[1]).toMatch(/text-overflow:\s*ellipsis/);
    expect(element?.[1]).toMatch(/overflow:\s*hidden/);
  });
});

describe("this month breakdowns states", () => {
  it("Given the breakdowns are loading, when This month shows its numbers, then three skeleton cards show below the tiles", () => {
    const html = page({ breakdowns: undefined, breakdownsView: "loading" });

    const skeletons = html.match(/data-skeleton="card"/g) ?? [];

    expect(skeletons).toHaveLength(3);
    expect(html.indexOf('data-skeleton="card"')).toBeGreaterThan(html.indexOf("Cancel rate"));
  });

  it('Given the breakdowns failed while the month loaded, when This month shows, then the tiles show and "Breakdowns couldn\'t load" with Try again shows in place of the cards', () => {
    const html = page({ breakdowns: undefined, breakdownsView: "error" });

    const text = words(html);

    expect(text).toContain("Revenue");
    expect(text).toContain("$18,420");
    expect(text).toContain("Breakdowns couldn't load");
    expect(text).toContain("Try again");
    expect(text).not.toContain("6-month revenue");
  });

  it("Given an empty month (B106 empty state), when This month shows, then no highlights or cards show", () => {
    const empty = { ...november, current: numbers({ jobsDone: 0, jobsCanceled: 0 }) };
    const html = page({ month: empty, state: "empty", breakdownsView: "none" });

    const text = words(html);

    // The same breakdowns show on a month with jobs.
    expect(words(page())).toContain("6-month revenue");
    expect(html).not.toContain('aria-label="Highlights"');
    expect(text).not.toContain("6-month revenue");
    expect(text).not.toContain("Profit by job type");
    expect(text).not.toContain("By technician");
  });
});
