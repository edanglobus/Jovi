// Spec: agent-os/specs/2026-12-23-2125-phone-my-month (B462), "My month" and "States". Assumed door of my-month.ts:
//   myMonthLookBack(businesses): its row in Look back, or null
//   myMonthPage({ employers, picked, month, current, reads, balances, settleUpOn }), all the page shows:
//     employers { id, name }[] in the API's order; picked: an employer's id, "compare", or null (what opens first)
//     month: the one asked, null for the running one; current: the running month once known, or null
//     reads, balances (cents, null: not read) and settleUpOn (yyyy-mm-dd or null) are by employer id
//   gives { chips { id, label, on }[], month { label, previous, next }, body } and body is, by `kind`:
//     loading { text }, refused { text }, failed { text, retry },
//     month { stale, earned, toSettle, days, numbers, jobTypes, months, firstJobs }, a part that is not there is null,
//     or compare (compare.test.ts)
//   A card has `title`, and `topic` when the title says something else. A chart's part has its words in `title`.
//   Chart props are the web's: `lines`, `marks`, `rows` with `top`, `columns` with `top` and `bars { size }[]`
import type { OwnMonth } from "@jovi/shared";
import * as shared from "@jovi/shared";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  APEX,
  BRIGHT,
  dayRows,
  december,
  jobPay,
  ME,
  noJobs,
  november,
  OWN_SHOP,
} from "./fake-own-pay";
import { insightsLookBack } from "./insights";
import { type MyMonthInput, myMonthLookBack, myMonthPage } from "./my-month";

const TECH = ["balance.view_own"] as const;
const OWNER = ["balance.view_own", "balance.view_all", "analytics.view_all"] as const;

const read = (data: OwnMonth) => ({ data, errorCode: null, isPending: false });
const pageOf = (data: OwnMonth, parts: Partial<MyMonthInput> = {}) =>
  myMonthPage({
    employers: [{ id: BRIGHT, name: "Bright Home" }],
    picked: null,
    month: null,
    current: null,
    reads: { [BRIGHT]: read(data) },
    balances: { [BRIGHT]: -31000 },
    balanceErrors: {},
    settleUpOn: { [BRIGHT]: "2026-12-25" },
    ...parts,
  });
/** The month's cards, once it was read. */
function cards(data: OwnMonth, parts: Partial<MyMonthInput> = {}) {
  const { body } = pageOf(data, parts);
  if (body.kind !== "month") throw new Error(`the page is ${body.kind}`);
  return body;
}
/** Every text of a part, without the names of its fields. */
const words = (part: unknown): string => {
  if (typeof part === "string") return part;
  return part && typeof part === "object" ? Object.values(part).map(words).join("\n") : "";
};
const dayOf = (data: OwnMonth, day: number) =>
  cards(data).days?.cells.find((one) => one.day === day);

afterEach(() => {
  vi.useRealTimers();
});

describe("Look back", () => {
  it("Given Look back, then My month shows with an employer, Insights with a business the person sees all of, and both for a person with both", () => {
    const titles = [
      { [BRIGHT]: TECH },
      { [OWN_SHOP]: OWNER },
      { [BRIGHT]: TECH, [OWN_SHOP]: OWNER },
    ].map((businesses) =>
      [myMonthLookBack(businesses as never), insightsLookBack(businesses as never)].map(
        (row) => row && [row.title, row.line, row.href],
      ),
    );

    const mine = ["My month", "What you earned, by day and job type", "/my-month"];
    const business = ["Insights", "What you kept, by job type and tech", "/insights"];
    expect(titles).toEqual([
      [mine, null],
      [null, business],
      [mine, business],
    ]);
  });

  it("Given Look back, then an employer is the business with `balance.view_own` and not `balance.view_all`, by the rule in `@jovi/shared`", () => {
    const { balanceBusinesses } = shared as unknown as {
      balanceBusinesses?: (businesses: Record<string, readonly string[]>) => string[];
    };

    const employers = balanceBusinesses?.({
      [APEX]: TECH,
      [BRIGHT]: TECH,
      [OWN_SHOP]: OWNER,
      [ME]: ["job.create"],
    });

    expect(employers).toEqual([BRIGHT, APEX]);
  });
});

describe("You earned", () => {
  // Only this card is tinted: screens.test.ts.
  it('Given December 22 with 4 priced booked jobs, then the first card says what was earned and "About $2,438 by December 31, with the 4 jobs you have booked"', () => {
    const { earned } = cards(december());

    expect(earned).toMatchObject({ topic: "You earned this month", title: "$2,179" });
    expect(earned.lines).toEqual(["About $2,438 by December 31, with the 4 jobs you have booked"]);
    expect(earned.chart?.lines.map((one) => one.label)).toEqual(["December", "Booked", "November"]);
    expect(earned.chart?.marks?.find((mark) => mark.label === "Today")?.day).toBe(22);
  });

  it('Given booked jobs with no price, then the first card also says "2 more have no price yet"', () => {
    const { earned } = cards(
      december({ expected: { earningsCents: 243790, jobsAdded: 4, jobsWithoutPrice: 2 } }),
    );

    expect(earned.lines.join(" ")).toMatch(/4 jobs you have booked\W+2 more have no price yet/);
  });

  it('Given a finished month, then it says "You earned in November" with no booked line, no Today and no To settle', () => {
    const body = cards(november(), { month: "2026-11", current: "2026-12" });

    expect(body.earned).toMatchObject({ topic: "You earned in November", title: "$3,457" });
    expect(body.earned.lines).toEqual([]);
    expect(body.earned.chart?.lines.map((one) => one.label)).toEqual(["November", "October"]);
    expect(body.toSettle).toBeNull();
    expect(body.days?.cells.some((cell) => cell.isToday)).toBe(false);
    expect(words(body)).not.toMatch(/today|booked/i);
  });
});

describe("To settle", () => {
  it('Given a balance of -31000, 6300 or 0, then the row says "You owe $310.00", "Bright Home owes you $63.00", or is not there', () => {
    const rows = [-31000, 6300, 0].map(
      (cents) => cards(december(), { balances: { [BRIGHT]: cents } }).toSettle,
    );

    expect(rows.map((row) => row?.title)).toEqual([
      "You owe $310.00",
      "Bright Home owes you $63.00",
      undefined,
    ]);
    expect(rows[0]).toMatchObject({ href: "/money", date: { day: "25" } });
    expect(rows[0]?.date?.weekday).toMatch(/^fri$/i);
  });

  it("Given a balance or a settle-up date that was not read, then no wrong amount and no wrong day show", () => {
    const noDate = cards(december(), { settleUpOn: { [BRIGHT]: null } });
    const noBalance = cards(december(), { balances: { [BRIGHT]: null } });

    expect(noDate.toSettle).toMatchObject({ title: "You owe $310.00", date: null });
    expect(noBalance.toSettle).toBeNull();
  });
});

describe("Your days", () => {
  it("Given a day with no job, one that paid $0 and one below $0, then the first has no amount and the others show theirs", () => {
    const rows = [...dayRows([null, 0, -12, 1125]), ...december().days.rows.slice(4)];
    const data = december({ days: { bestDay: 18, rows } });

    const amounts = [1, 2, 3, 4].map((day) => dayOf(data, day)?.amount);

    expect(amounts[0]).toBeNull();
    expect(amounts[1]).toBe("$0");
    expect(amounts[2]).toMatch(/^[-−]\$12$/);
    // Made by our own rule: iPhones have no compact numbers. The reader gets the full amount.
    expect(amounts[3]).toBe("$1.1K");
    expect(dayOf(data, 4)?.title).toContain("$1,125");
  });

  it("Given a tech taps a day in My month, then My week opens on that week and that employer; a day after today is no button", () => {
    const { days } = cards(december());
    const hrefs = days?.cells.map(({ href }) => href) ?? [];

    expect(hrefs).toHaveLength(31);
    // December 1 is a Tuesday; the calendar starts on Sunday.
    expect(days?.startsOn).toBe(2);
    expect(hrefs[17]).toBe(`/my-week?businessId=${BRIGHT}&day=2026-12-18`);
    expect(hrefs[21]).toBe(`/my-week?businessId=${BRIGHT}&day=2026-12-22`);
    expect(hrefs.slice(0, 22)).not.toContain(null);
    expect(new Set(hrefs.slice(22))).toEqual(new Set([null]));
  });
});

describe("the numbers", () => {
  it('Given a running month and one that is over, then the four numbers compare "by Nov 22" and "in Oct"', () => {
    const items = [december(), november()].map((data) =>
      cards(data).numbers?.map(({ label, value, line }) => [label, value, line]),
    );

    expect(items[0]).toEqual([
      ["Jobs done", "32", "on 17 days"],
      ["Per job", "$68", "$69 by Nov 22"],
      ["Per day worked", "$128", "$157 by Nov 22"],
      ["Canceled", "3", "of 35 jobs"],
    ]);
    expect(items[1]?.slice(1, 3)).toEqual([
      ["Per job", "$69", "$66 in Oct"],
      ["Per day worked", "$157", "$149 in Oct"],
    ]);
  });
});

describe("what is named", () => {
  it('Given a job type with `isTooFew`, then its line says "too few to compare" and it is never the blue bar', () => {
    const data = december();
    const [safe, smart] = data.jobTypes.rows;

    const { jobTypes } = cards(data);

    expect(jobTypes).toMatchObject({
      topic: "What pays you best",
      title: "Smart lock install pays you $77 a job",
      top: smart?.jobTypeId,
    });
    expect(jobTypes?.top).not.toBe(safe?.jobTypeId);
    expect(jobTypes?.rows.map((row) => [row.label, row.value, row.line]).slice(0, 2)).toEqual([
      ["Safe opening", "$162 a job", "2 jobs, $324 in all, too few to compare"],
      ["Smart lock install", "$77 a job", "4 jobs, $307 in all"],
    ]);
  });

  it("Given `bestDay`, `bestMonth` or the job type title is null, then the topic is the title and none is full blue", () => {
    const data = december();
    const named = cards(data);
    const none = cards({
      ...data,
      days: { ...data.days, bestDay: null },
      jobTypes: { ...data.jobTypes, title: null },
      bestMonth: null,
    });

    const heads = [none.days, none.jobTypes, none.months].map((card) => [
      card?.topic ?? null,
      card?.title,
    ]);
    expect(heads).toEqual([
      [null, "Your days"],
      [null, "What pays you best"],
      [null, "Month by month"],
    ]);
    expect([none.days?.top, none.jobTypes?.top]).toEqual([null, null]);
    expect(none.months?.columns.some((column) => column.top)).toBe(false);
    // And with something to name, it is named.
    expect(named.days).toMatchObject({
      topic: "Your days",
      title: "Friday, December 18, was your best day",
      top: 18,
    });
    expect(named.months).toMatchObject({
      topic: "Month by month",
      title: "November was your best month",
    });
    expect(named.months?.columns.filter(({ top }) => top).map(({ label }) => label)).toEqual([
      "Nov",
    ]);
  });
});

describe("first jobs", () => {
  it('Given `firstJobs` with 3 jobs, then the page shows those jobs, "Your charts show here after 7 more jobs", and no charts', () => {
    const jobs = [
      jobPay(18, "Car key", [26000, 5500, 7175]),
      jobPay(17, "Lockout", [13500, 0, 4725]),
      jobPay(16, "Rekey", [12000, 0, 4200]),
    ];

    const body = cards(december({ firstJobs: { jobsToGo: 7, jobs } }));

    expect(body.firstJobs?.rows.map(({ title, amount }) => [title, amount])).toEqual([
      ["Car key", "$71.75"],
      ["Lockout", "$47.25"],
      ["Rekey", "$42.00"],
    ]);
    expect(words(body.firstJobs?.rows[0])).toContain("$260 less $55 parts, your 35%");
    expect(words(body.firstJobs?.rows[0])).toMatch(/Dec(ember)? 18/);
    expect(words(body.firstJobs)).toContain("Your charts show here after 7 more jobs");
    // With its cents, as the jobs under it.
    expect(body.earned.title).toBe("$2,178.90");
    expect(body.earned.chart).toBeNull();
    expect([body.days, body.numbers, body.jobTypes, body.months]).toEqual([null, null, null, null]);
  });
});

describe("charts in words", () => {
  // How the drawings are read aloud: packages/ui/src/insights-charts.test.tsx.
  it("Given a chart, then each value can also be read as text, with a screen reader and without color", () => {
    const { earned, days, jobTypes, months } = cards(december());

    const points = earned.chart?.lines.flatMap((line) => line.points) ?? [];
    const worked = days?.cells.filter((cell) => cell.amount !== null) ?? [];
    expect(points.at(21)?.title).toContain("$2,179");
    expect(points.every((point) => point.title.includes("$"))).toBe(true);
    expect(worked).toHaveLength(17);
    expect(worked.every((cell) => /December \d+.*\$/.test(cell.title))).toBe(true);
    expect(jobTypes?.rows.every((row) => row.value.includes("$"))).toBe(true);
    expect(months?.columns.map(({ title }) => title)).toEqual([
      expect.stringMatching(/July.*\$2,710/),
      expect.stringMatching(/August.*\$2,621/),
      expect.stringMatching(/September.*\$2,088/),
      expect.stringMatching(/October.*\$2,970/),
      expect.stringMatching(/November.*\$3,457/),
      expect.stringMatching(/December.*\$2,179/),
    ]);
  });
});

describe("states", () => {
  it('Given a month with no job done, then "$0" and "No finished jobs in November" show, with no days and no job types', () => {
    const over = cards(noJobs(november()), { month: "2026-11", current: "2026-12" });
    const running = cards(noJobs(december()));
    const canceled = cards(noJobs(november(), 2));

    expect(over.earned.title).toBe("$0");
    expect(over.earned.lines).toEqual(["No finished jobs in November"]);
    expect([over.days, over.jobTypes, over.numbers]).toEqual([null, null, null]);
    expect(running.earned.lines).toEqual(["No finished jobs in December yet"]);
    // The four numbers only with a canceled job.
    expect(canceled.numbers?.at(-1)).toMatchObject({ label: "Canceled", value: "2" });
  });

  it("Given the business's day is December 31 and the phone's is January 1, then the page is December and today is the 31st", () => {
    vi.useFakeTimers({ now: new Date("2027-01-01T05:30:00.000Z") });
    const rows = dayRows(Array.from({ length: 31 }, () => 70));

    const page = pageOf(december({ throughDay: 31, days: { bestDay: null, rows } }));

    expect(page.month).toEqual({ label: "December", previous: "2026-11", next: null });
    const { body } = page;
    if (body.kind !== "month") throw new Error(`the page is ${body.kind}`);
    expect(body.days?.cells.filter((cell) => cell.isToday).map((cell) => cell.day)).toEqual([31]);
    expect(body.earned.topic).toBe("You earned this month");
  });

  it("Given the arrows of My month, then next stops at the running month and back stops 11 months before it", () => {
    const january = november({ month: "2026-01", throughDay: 31 });

    const last = pageOf(january, { month: "2026-01", current: "2026-12" }).month;
    const middle = pageOf(november(), { month: "2026-11", current: "2026-12" }).month;

    expect(last).toMatchObject({ previous: null, next: "2026-02" });
    expect(middle).toMatchObject({ previous: "2026-10", next: "2026-12" });
  });
});
