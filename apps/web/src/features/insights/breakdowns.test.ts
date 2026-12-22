// Spec: agent-os/specs/2026-12-15-1125-month-breakdowns (Web cards, Web states). The API decides
// every number and which highlights apply; this only words them, sizes bars, folds "Other" and
// picks the cards' state. Plain .ts, tested in node.
// Assumed shape (breakdowns.ts):
// - `highlightCards(breakdowns)`: `{ kind, title, subtitle }[]`, one per API highlight, same order
// - `trendCard(breakdowns)`: `{ subtitle: string | null, bars: { month, label, amount, size,
//   current }[] }`; `size` 0..1 against the highest month, `current` the asked month
// - `jobTypeRows(profitByJobType)`: `{ key, name, amount, size }[]`, at most 5 (4 and "Other");
//   `key` is the job type id, "other" for the folded row
// - `techRows(byTech)`: `{ key, name, jobs, amount, size }[]`; `size` 0..1 of the highest revenue
// - `breakdownsView(pageState, { isPending, hasData, errorCode })`:
//   "none" | "loading" | "error" | "ready"
// The breakdowns are asked with `insightsQuery`, the tiles' own ask (see the page's DOM tests).
import { DAY_HOURS, type MonthBreakdowns, WEEKDAYS } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import {
  breakdownsView,
  highlightCards,
  hourCard,
  jobTypeRows,
  leadSourceCard,
  paymentCard,
  techRows,
  trendCard,
  weekdayCard,
} from "./breakdowns";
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
  it('Given tech lines, when By technician shows, then each row has the name, "58 jobs" and "$7,540"; the no-tech line reads "Unassigned" and a null name "Removed person"', () => {
    const lines = [
      { techId: DANI, name: "Dani", jobsDone: 58, revenueCents: 754000 },
      { techId: ANN, name: null, jobsDone: 12, revenueCents: 150000 },
      { techId: null, name: null, jobsDone: 2, revenueCents: 30000 },
    ];

    const rows = techRows(lines);

    expect(rows[0]).toEqual({
      key: DANI,
      name: "Dani",
      jobs: "58 jobs",
      amount: "$7,540",
      size: 1,
    });
    expect(rows[1]).toMatchObject({ name: "Removed person", jobs: "12 jobs", amount: "$1,500" });
    expect(rows[2]).toMatchObject({ name: "Unassigned", jobs: "2 jobs", amount: "$300" });
    expect(rows[1]?.size).toBeCloseTo(150000 / 754000);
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

// B247 (spec agent-os/specs/2026-12-18-2040-web-breakdown-cards): the four new This month cards.
// Assumed shape (breakdowns.ts):
// - `paymentCard(byPaymentMethod)` and `leadSourceCard(byLeadSource)`:
//   `{ subtitle: string | null, rows: { key, name, amount, size }[] }`, rows in API order
// - `weekdayCard(byWeekday)` and `hourCard(byHour)`:
//   `{ subtitle: string | null, columns: { key, label, size, top, title }[] }`

type PaymentLine = MonthBreakdowns["byPaymentMethod"][number];
type SourceLine = MonthBreakdowns["byLeadSource"][number];

const pay = (method: PaymentLine["method"], revenueCents: number): PaymentLine => ({
  method,
  jobsDone: 3,
  revenueCents,
  collectedByTechsCents: 0,
});

const source = (leadSource: SourceLine["leadSource"], revenueCents: number): SourceLine => ({
  leadSource,
  jobsDone: 3,
  revenueCents,
});

/** Revenue per weekday, 0 = Sunday, as the API sends it. */
const weekdays = (revenue: number[], jobs: number[] = revenue.map(() => 1)) =>
  Array.from({ length: WEEKDAYS }, (_, weekday) => ({
    weekday,
    jobsDone: jobs[weekday] ?? 0,
    revenueCents: revenue[weekday] ?? 0,
  }));

/** Jobs per hour, 0 to 23; the rest 0. */
const hours = (jobs: Record<number, number>) =>
  Array.from({ length: DAY_HOURS }, (_, hour) => ({
    hour,
    jobsDone: jobs[hour] ?? 0,
    revenueCents: (jobs[hour] ?? 0) * 10000,
  }));

const designPayments = [
  pay("cash", 1124000),
  pay("card", 442000),
  pay("check", 166000),
  pay("zelle", 110000),
];

describe("by payment method card", () => {
  it('Given lines cash $11,240, card $4,420, check $1,660, zelle $1,100, when the card is worded, then the rows read "Cash · 61%" "$11,240", "Card · 24%" "$4,420", "Check · 9%" "$1,660", "Zelle · 6%" "$1,100" in that order and the subtitle reads "Cash was 61% of payments"', () => {
    const lines = designPayments;

    const card = paymentCard(lines);

    expect(card.rows.map(({ name, amount }) => [name, amount])).toEqual([
      ["Cash · 61%", "$11,240"],
      ["Card · 24%", "$4,420"],
      ["Check · 9%", "$1,660"],
      ["Zelle · 6%", "$1,100"],
    ]);
    expect(card.subtitle).toBe("Cash was 61% of payments");
  });

  it("Given those lines, when the bars are sized, then cash is 1 and each other bar is its revenue over $11,240", () => {
    const lines = designPayments;

    const card = paymentCard(lines);

    expect(card.rows[0]?.size).toBe(1);
    expect(card.rows[1]?.size).toBeCloseTo(442000 / 1124000);
    expect(card.rows[2]?.size).toBeCloseTo(166000 / 1124000);
    expect(card.rows[3]?.size).toBeCloseTo(110000 / 1124000);
  });

  it("Given a share that is 60.496% (6050 basis points half up), when the row is worded, then it reads 61%, the same as the `top_payment_method` highlight", () => {
    const lines = [pay("cash", 60496), pay("card", 39504)];

    const card = paymentCard(lines);

    expect(card.rows[0]?.name).toBe("Cash · 61%");
    expect(card.subtitle).toBe("Cash was 61% of payments");
  });

  it('Given a line with method null, when the card is worded, then its row reads "Not set" and stays last', () => {
    // The null line has the most money, so only the API's order keeps it last.
    const lines = [pay("cash", 30000), pay("card", 20000), pay(null, 50000)];

    const card = paymentCard(lines);

    expect(card.rows.at(-1)?.name).toMatch(/^Not set/);
    expect(card.rows.map((row) => row.name)).toEqual(["Cash · 30%", "Card · 20%", "Not set · 50%"]);
  });

  it('Given the null line has the most money, when the card is worded, then the subtitle names the top line with a method ("Cash was 30% of payments"), and with money only on the null line there is no subtitle', () => {
    const lines = [pay("cash", 30000), pay("card", 20000), pay(null, 50000)];
    const onlyNull = [pay("cash", 0), pay(null, 50000)];

    const card = paymentCard(lines);
    const nullCard = paymentCard(onlyNull);

    expect(card.subtitle).toBe("Cash was 30% of payments");
    expect(nullCard.subtitle).toBeNull();
  });

  it("Given every line has revenue 0, when the card is worded, then rows read 0% and there is no subtitle", () => {
    const lines = [pay("cash", 0), pay("card", 0)];

    const card = paymentCard(lines);

    expect(card.rows.map((row) => row.name)).toEqual(["Cash · 0%", "Card · 0%"]);
    expect(card.rows.map((row) => row.size)).toEqual([0, 0]);
    expect(card.subtitle).toBeNull();
  });
});

describe("by lead source card", () => {
  it('Given lines Google $6,980, repeat $4,870, referral $3,310, Yelp $1,840, other $1,420, when the card is worded, then the rows read "Google", "Repeat", "Referral", "Yelp", "Other" with their amounts in that order and the subtitle reads "Google brought the most money"', () => {
    const lines = [
      source("google", 698000),
      source("repeat", 487000),
      source("referral", 331000),
      source("yelp", 184000),
      source("other", 142000),
    ];

    const card = leadSourceCard(lines);

    expect(card.rows.map(({ name, amount }) => [name, amount])).toEqual([
      ["Google", "$6,980"],
      ["Repeat", "$4,870"],
      ["Referral", "$3,310"],
      ["Yelp", "$1,840"],
      ["Other", "$1,420"],
    ]);
    expect(card.rows[0]?.size).toBe(1);
    expect(card.rows[1]?.size).toBeCloseTo(487000 / 698000);
    expect(card.subtitle).toBe("Google brought the most money");
  });

  it('Given a line with lead source null, when the card is worded, then its row reads "Not set" and stays last', () => {
    // The null line has the most money, so only the API's order keeps it last.
    const lines = [source("google", 30000), source("yelp", 20000), source(null, 50000)];

    const card = leadSourceCard(lines);

    expect(card.rows.map((row) => row.name)).toEqual(["Google", "Yelp", "Not set"]);
  });

  it('Given the null line has the most money, when the card is worded, then the subtitle names the top line with a source ("Google brought the most money"), and with money only on the null line there is no subtitle', () => {
    const lines = [source("google", 30000), source("yelp", 20000), source(null, 50000)];
    const onlyNull = [source("google", 0), source(null, 50000)];

    const card = leadSourceCard(lines);
    const nullCard = leadSourceCard(onlyNull);

    expect(card.subtitle).toBe("Google brought the most money");
    expect(nullCard.subtitle).toBeNull();
  });

  it("Given every line has revenue 0, when the card is worded, then there is no subtitle", () => {
    const lines = [source("google", 0), source("yelp", 0)];

    const card = leadSourceCard(lines);

    expect(card.rows.map((row) => row.name)).toEqual(["Google", "Yelp"]);
    expect(card.subtitle).toBeNull();
  });
});

// Sun, Mon, Tue, Wed, Thu, Fri, Sat
const week = [100000, 200000, 150000, 180000, 250000, 360000, 421000];

describe("by weekday card", () => {
  it("Given the 7 API weekdays (0 = Sunday), when the card is built, then the columns read Mon, Tue, Wed, Thu, Fri, Sat, Sun in that order", () => {
    const lines = weekdays(week);

    const card = weekdayCard(lines);

    expect(card.columns.map((column) => column.label)).toEqual([
      "Mon",
      "Tue",
      "Wed",
      "Thu",
      "Fri",
      "Sat",
      "Sun",
    ]);
  });

  it("Given Saturday has the most revenue, when the card is built, then Saturday's bar is 1 and marked top, the others are their revenue over Saturday's, and the subtitle reads \"Saturday paid the most\"", () => {
    const lines = weekdays(week);

    const card = weekdayCard(lines);

    const saturday = card.columns[5];
    expect(saturday).toMatchObject({ label: "Sat", size: 1, top: true });
    expect(card.columns.filter((column) => column.top)).toHaveLength(1);
    expect(card.columns[0]?.size).toBeCloseTo(200000 / 421000);
    expect(card.columns[6]?.size).toBeCloseTo(100000 / 421000);
    expect(card.subtitle).toBe("Saturday paid the most");
  });

  it("Given Friday and Saturday tie on the most revenue, when the card is built, then Friday is marked top", () => {
    const lines = weekdays([0, 100, 100, 100, 100, 500, 500]);

    const card = weekdayCard(lines);

    expect(card.columns.filter((column) => column.top).map((column) => column.label)).toEqual([
      "Fri",
    ]);
    expect(card.subtitle).toBe("Friday paid the most");
  });

  it("Given no weekday has revenue, when the card is built, then no bar is marked top and there is no subtitle", () => {
    const lines = weekdays([0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0]);

    const card = weekdayCard(lines);

    expect(card.columns).toHaveLength(7);
    expect(card.columns.some((column) => column.top)).toBe(false);
    expect(card.columns.map((column) => column.size)).toEqual([0, 0, 0, 0, 0, 0, 0]);
    expect(card.subtitle).toBeNull();
  });

  it('Given Saturday $4,210 from 12 jobs, when its bar shows, then its hover title reads "Sat · $4,210 · 12 jobs"', () => {
    const lines = weekdays(week, [1, 1, 1, 1, 1, 1, 12]);

    const card = weekdayCard(lines);

    expect(card.columns[5]?.title).toBe("Sat · $4,210 · 12 jobs");
  });
});

describe("by hour card", () => {
  it("Given jobs only between 8 AM and 7 PM, when the card is built, then it shows 12 columns labeled 8a, 9a, 10a, 11a, 12p, 1p, 2p, 3p, 4p, 5p, 6p, 7p", () => {
    const lines = hours({ 9: 3, 13: 2, 17: 1 });

    const card = hourCard(lines);

    expect(card.columns.map((column) => column.label)).toEqual([
      "8a",
      "9a",
      "10a",
      "11a",
      "12p",
      "1p",
      "2p",
      "3p",
      "4p",
      "5p",
      "6p",
      "7p",
    ]);
  });

  it("Given a job at hour 6 and one at hour 22, when the card is built, then the columns run 6a to 10p", () => {
    const lines = hours({ 6: 1, 12: 4, 22: 1 });

    const card = hourCard(lines);

    const labels = card.columns.map((column) => column.label);
    expect(labels).toHaveLength(17);
    expect(labels[0]).toBe("6a");
    expect(labels.at(-1)).toBe("10p");
  });

  it("Given 10 AM has the most jobs, when the card is built, then 10a's bar is 1 and marked top and the others are their jobs over 10a's", () => {
    const lines = hours({ 8: 2, 9: 5, 10: 8, 11: 4, 15: 1 });

    const card = hourCard(lines);

    const at = (label: string) => card.columns.find((column) => column.label === label);
    expect(at("10a")).toMatchObject({ size: 1, top: true });
    expect(card.columns.filter((column) => column.top)).toHaveLength(1);
    expect(at("9a")?.size).toBeCloseTo(5 / 8);
    expect(at("3p")?.size).toBeCloseTo(1 / 8);
    expect(at("12p")?.size).toBe(0);
  });

  it('Given 9 AM and 10 AM together have the most jobs of any two hours side by side, when the card is built, then the subtitle reads "Most jobs start 9 to 11 AM"', () => {
    const lines = hours({ 8: 2, 9: 5, 10: 6, 11: 3 });

    const card = hourCard(lines);

    expect(card.subtitle).toBe("Most jobs start 9 to 11 AM");
  });

  it('Given the busiest two hours are 11 AM and 12 PM, when the card is built, then the subtitle reads "Most jobs start 11 AM to 1 PM"', () => {
    const lines = hours({ 9: 1, 11: 5, 12: 6, 13: 2 });

    const card = hourCard(lines);

    expect(card.subtitle).toBe("Most jobs start 11 AM to 1 PM");
  });

  it("Given two windows tie, when the card is built, then the subtitle names the earlier one", () => {
    const lines = hours({ 9: 4, 10: 4, 14: 4, 15: 4 });

    const card = hourCard(lines);

    expect(card.subtitle).toBe("Most jobs start 9 to 11 AM");
  });

  it('Given the most jobs are at 11 PM and midnight, when the card is built, then the window stays within the day and the subtitle reads "Most jobs start 10 PM to 12 AM"', () => {
    const lines = hours({ 0: 4, 22: 1, 23: 5 });

    const card = hourCard(lines);

    expect(card.subtitle).toBe("Most jobs start 10 PM to 12 AM");
  });

  it("Given no jobs in any hour, when the card is built, then no bar is marked top and there is no subtitle", () => {
    const lines = hours({});

    const card = hourCard(lines);

    expect(card.columns).toHaveLength(12);
    expect(card.columns.some((column) => column.top)).toBe(false);
    expect(card.subtitle).toBeNull();
  });
});
