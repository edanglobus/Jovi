// Spec: agent-os/specs/2026-12-15-1125-month-breakdowns (Web cards, Web states). The API decides
// every number and which highlights apply; this only words them, sizes bars, folds "Other" and
// picks the cards' state. Plain .ts, tested in node.
// Assumed shape (breakdowns.ts):
// - `highlightCards(breakdowns)`: `{ kind, title, subtitle }[]`, one per API highlight, same order
// - `trendCard(breakdowns)`: `{ subtitle: string | null, bars: { month, label, amount, size,
//   current }[] }`; `size` 0..1 against the highest month, `current` the asked month
// - `jobTypeRows(profitByJobType)`: `{ key, name, amount, size }[]`, at most 5 (4 and "Other");
//   `key` is the job type id, "other" for the folded row
// - `techRows(byTech)`: `{ initial, name, jobs, amount }[]`
// - `breakdownsView(pageState, { isPending, hasData, errorCode })`:
//   "none" | "loading" | "error" | "ready"
// The breakdowns are asked with `insightsQuery`, the tiles' own ask (see the page's DOM tests).
import { DAY_HOURS, type MonthBreakdowns, WEEKDAYS } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { breakdownsView, highlightCards, jobTypeRows, techRows, trendCard } from "./breakdowns";
import { insightsQuery } from "./insights";

const DANI = "0193b6a0-7c00-7000-8000-0000000000a3";
const ANN = "0193b6a0-7c00-7000-8000-0000000000a1";
const typeId = (n: number) => `0193b6a0-7c00-7000-8000-0000000000e${n}`;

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
    { jobTypeId: typeId(1), name: "AC service call", jobsDone: 54, profitCents: 421000 },
  ],
  byTech: [{ techId: DANI, name: "Dani", jobsDone: 58, revenueCents: 754000 }],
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
      jobTypeId: typeId(1),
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

const ready = { isPending: false, hasData: true, errorCode: null };

describe("breakdowns highlights", () => {
  it('Given three highlights, when This month shows, then they read "AC service call was 38% of profit" / "$4,210 from 54 jobs", "Dani brought in 41% of revenue" / "$7,540 from 58 jobs" and "November is your best month in 6" / "$18,420 revenue"', () => {
    const month = breakdowns();

    const cards = highlightCards(month);

    expect(cards.map(({ kind, title, subtitle }) => [kind, title, subtitle])).toEqual([
      ["top_job_type", "AC service call was 38% of profit", "$4,210 from 54 jobs"],
      ["top_tech", "Dani brought in 41% of revenue", "$7,540 from 58 jobs"],
      ["best_month", "November is your best month in 6", "$18,420 revenue"],
    ]);
  });

  it("Given no highlights, when This month shows, then there is no highlight card", () => {
    const month = breakdowns({ highlights: [] });

    const cards = highlightCards(month);

    expect(cards).toEqual([]);
  });
});

// B192 (Web: design This month highlight). Spec: agent-os/specs/2026-12-15-1200-more-breakdowns
// Assumed: `highlightCards` words `top_payment_method` with the `jobs.payment.*` method word.
describe("breakdowns payment method highlight", () => {
  const topPayment = (parts: {
    method: "cash" | "card";
    shareBasisPoints: number;
    collectedByTechsCents: number;
    revenueCents: number;
    jobsDone: number;
  }) => ({ kind: "top_payment_method" as const, ...parts });

  it('Given a top_payment_method highlight of cash, 6100 basis points, $11,240 collected by techs, when This month shows, then its card reads "Cash was 61% of payments" / "$11,240 collected by techs"', () => {
    const month = breakdowns({
      highlights: [
        topPayment({
          method: "cash",
          shareBasisPoints: 6100,
          collectedByTechsCents: 1124000,
          revenueCents: 1124000,
          jobsDone: 80,
        }),
      ],
    });

    const cards = highlightCards(month);

    expect(cards).toEqual([
      {
        kind: "top_payment_method",
        title: "Cash was 61% of payments",
        subtitle: "$11,240 collected by techs",
      },
    ]);
  });

  it('Given a top_payment_method highlight of card, 2900 basis points, 0 collected by techs, $5,400 from 30 jobs, when it shows, then it reads "Card was 29% of payments" / "$5,400 from 30 jobs"', () => {
    const month = breakdowns({
      highlights: [
        topPayment({
          method: "card",
          shareBasisPoints: 2900,
          collectedByTechsCents: 0,
          revenueCents: 540000,
          jobsDone: 30,
        }),
      ],
    });

    const cards = highlightCards(month);

    expect(cards).toEqual([
      {
        kind: "top_payment_method",
        title: "Card was 29% of payments",
        subtitle: "$5,400 from 30 jobs",
      },
    ]);
  });

  it("Given the highlights top_job_type, top_payment_method, top_tech, when This month shows, then the cards are in that order", () => {
    const [topJobType, topTech] = breakdowns().highlights;
    const month = breakdowns({
      highlights: [
        topJobType as MonthBreakdowns["highlights"][number],
        topPayment({
          method: "cash",
          shareBasisPoints: 6100,
          collectedByTechsCents: 1124000,
          revenueCents: 1124000,
          jobsDone: 80,
        }),
        topTech as MonthBreakdowns["highlights"][number],
      ],
    });

    const cards = highlightCards(month);

    expect(cards.map(({ kind, title }) => [kind, title])).toEqual([
      ["top_job_type", "AC service call was 38% of profit"],
      ["top_payment_method", "Cash was 61% of payments"],
      ["top_tech", "Dani brought in 41% of revenue"],
    ]);
  });
});

describe("breakdowns 6-month revenue", () => {
  it('Given the trend June to November with bestMonth 2026-11, when the 6-month revenue card shows, then it reads "November is your best month", six bars labeled "Jun" to "Nov", November\'s bar marked and highest, a 0 month an empty bar', () => {
    const month = breakdowns();

    const card = trendCard(month);

    expect(card.subtitle).toBe("November is your best month");
    expect(card.bars.map((bar) => bar.label)).toEqual(["Jun", "Jul", "Aug", "Sep", "Oct", "Nov"]);
    expect(card.bars.map((bar) => bar.current)).toEqual([false, false, false, false, false, true]);
    expect(card.bars[5]).toMatchObject({ month: "2026-11", amount: "$18,420", size: 1 });
    expect(Math.max(...card.bars.map((bar) => bar.size))).toBe(1);
    expect(card.bars[0]?.size).toBe(0);
    expect(card.bars[4]?.size).toBeCloseTo(1644600 / 1842000);
  });

  it("Given bestMonth null, when the card shows, then it has no subtitle", () => {
    const zeros = breakdowns().revenueByMonth.map((one) => ({ ...one, revenueCents: 0 }));
    const month = breakdowns({ revenueByMonth: zeros, bestMonth: null });

    const card = trendCard(month);

    expect(card.subtitle).toBeNull();
    expect(card.bars.map((bar) => bar.size)).toEqual([0, 0, 0, 0, 0, 0]);
  });
});

describe("breakdowns profit by job type", () => {
  it('Given seven job types, when Profit by job type shows, then it lists the first 4 and "Other" with the sum of the other 3, each with its amount and a bar sized against the highest row', () => {
    const profits = [421000, 298000, 298000, 150000, 50000, 30000, 20000];
    const lines = profits.map((profitCents, n) => ({
      jobTypeId: typeId(n + 1),
      name: `Type ${n + 1}`,
      jobsDone: 3,
      profitCents,
    }));

    const rows = jobTypeRows(lines);

    expect(rows.map(({ name, amount }) => [name, amount])).toEqual([
      ["Type 1", "$4,210"],
      ["Type 2", "$2,980"],
      ["Type 3", "$2,980"],
      ["Type 4", "$1,500"],
      ["Other", "$1,000"],
    ]);
    expect(rows[0]?.size).toBe(1);
    expect(rows[1]?.size).toBeCloseTo(298000 / 421000);
    expect(rows[4]?.size).toBeCloseTo(100000 / 421000);
  });

  it('Given two job types with the same name and more than 5 types, when the rows show, then each row is keyed by its job type id and the folded row by "other"', () => {
    const lines = [1, 2, 3, 4, 5, 6].map((n) => ({
      jobTypeId: typeId(n),
      name: n <= 2 ? "Rekey" : `Type ${n}`,
      jobsDone: 1,
      profitCents: 1000 * (7 - n),
    }));

    const rows = jobTypeRows(lines);

    expect(rows.map((row) => row.key)).toEqual([
      typeId(1),
      typeId(2),
      typeId(3),
      typeId(4),
      "other",
    ]);
  });

  it('Given a job type with profit below 0, when it shows, then its amount reads "−$40" and its bar is empty', () => {
    const lines = [
      { jobTypeId: typeId(1), name: "Rekey", jobsDone: 2, profitCents: 20000 },
      { jobTypeId: typeId(2), name: "Safe", jobsDone: 1, profitCents: -4000 },
    ];

    const rows = jobTypeRows(lines);

    expect(rows[1]).toEqual({ key: typeId(2), name: "Safe", amount: "−$40", size: 0 });
  });
});

describe("breakdowns by technician", () => {
  it('Given tech lines, when By technician shows, then each row has the initial, the name, "58 jobs" and "$7,540"; the no-tech line reads "Unassigned" and a null name "Former tech"', () => {
    const lines = [
      { techId: DANI, name: "Dani", jobsDone: 58, revenueCents: 754000 },
      { techId: ANN, name: null, jobsDone: 12, revenueCents: 150000 },
      { techId: null, name: null, jobsDone: 2, revenueCents: 30000 },
    ];

    const rows = techRows(lines);

    expect(rows[0]).toEqual({ initial: "D", name: "Dani", jobs: "58 jobs", amount: "$7,540" });
    expect(rows[1]).toMatchObject({ name: "Former tech", jobs: "12 jobs", amount: "$1,500" });
    expect(rows[2]).toMatchObject({ name: "Unassigned", jobs: "2 jobs", amount: "$300" });
  });
});

describe("breakdowns state", () => {
  it("Given the breakdowns are loading, when This month shows its numbers, then the cards are loading", () => {
    const query = { isPending: true, hasData: false, errorCode: null };

    const view = breakdownsView("ready", query);

    expect(view).toBe("loading");
  });

  it("Given the breakdowns failed while the month loaded, when This month shows, then the cards show the error in their place", () => {
    const query = { isPending: false, hasData: false, errorCode: "internal" };

    const view = breakdownsView("ready", query);

    expect(view).toBe("error");
  });

  it("Given an empty month (B106 empty state), when This month shows, then no highlights or cards show", () => {
    const view = breakdownsView("empty", ready);

    expect(view).toBe("none");
  });

  it.each(["permission_denied", "not_found"])(
    "Given the breakdowns answer %s with breakdowns held, when This month shows, then the held breakdowns no longer show",
    (code) => {
      const query = { isPending: false, hasData: true, errorCode: code };

      const view = breakdownsView("ready", query);

      expect(view).not.toBe("ready");
    },
  );

  it("Given the month or the business changes, when the page asks again, then the breakdowns are asked with the same business and month as the tiles", () => {
    const asks = [
      ["0193b6a0-7c00-7000-8000-00000000000a", null],
      ["0193b6a0-7c00-7000-8000-00000000000a", "2026-10"],
      ["0193b6a0-7c00-7000-8000-00000000000b", "2026-10"],
    ] as const;

    const queries = asks.map(([business, month]) => insightsQuery(business, month));

    expect(queries).toEqual([
      { businessId: "0193b6a0-7c00-7000-8000-00000000000a" },
      { businessId: "0193b6a0-7c00-7000-8000-00000000000a", month: "2026-10" },
      { businessId: "0193b6a0-7c00-7000-8000-00000000000b", month: "2026-10" },
    ]);
  });
});
