// Spec: agent-os/specs/2026-12-23-2125-phone-my-month (B462), "Compare". Compare is a body of `myMonthPage`
// (my-month.test.ts): { kind: "compare", stale, earned, sameJob, toSettle, months }
//   earned { topic, title, isStacked, employers { name, amount, lines }[] }: isStacked, each takes its own row
//   sameJob { topic, title, rows { label, line, cells { text, marked?, markWords? }[] }[] }: a cell per employer
//   toSettle { rows { title, line, amount }[] } or null
//   months { topic, title, charts { legend, columns { label, title, bars { size }[] }[] }[] }
// Assumed door of compare.ts: monthToAsk({ picked, answers }): the month Compare asks every employer, or null
// for the running one. `picked` is the person's month, or null
import type { OwnMonth } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { monthToAsk } from "./compare";
import { APEX, apexDecember, BRIGHT, december, THIRD } from "./fake-own-pay";
import { myMonthPage } from "./my-month";

const NAMES: Record<string, string> = {
  [BRIGHT]: "Bright Home",
  [APEX]: "Apex",
  [THIRD]: "Keyway",
};

const pageOf = (months: Record<string, OwnMonth>, picked: string | null = null) =>
  myMonthPage({
    employers: Object.keys(months).map((id) => ({ id, name: NAMES[id] ?? null })),
    picked,
    month: null,
    current: null,
    reads: Object.fromEntries(
      Object.entries(months).map(([id, data]) => [id, { data, errorCode: null, isPending: false }]),
    ),
    balances: { [BRIGHT]: -31000, [APEX]: 18640 },
    balanceErrors: {},
    settleUpOn: { [BRIGHT]: "2026-12-25", [APEX]: "2026-12-31" },
  });
const two = (bright: Partial<OwnMonth> = {}, apex: Partial<OwnMonth> = {}) => ({
  [BRIGHT]: december(bright),
  [APEX]: apexDecember(apex),
});
function compared(months: Record<string, OwnMonth>) {
  const { body } = pageOf(months);
  if (body.kind !== "compare") throw new Error(`the page is ${body.kind}`);
  return body;
}
/** The numbers of a month with another count of jobs and pay per job. */
const jobsAt = (data: OwnMonth, jobsDone: number, averageEarningsCents: number) => ({
  numbers: { ...data.numbers, jobsDone, averageEarningsCents },
});

describe("Compare", () => {
  it("Given a tech with 2 employers, then Compare opens first, shows each one's money and no total of both, also in no spoken text", () => {
    const page = pageOf(two());
    const body = compared(two());

    expect(page.chips.map(({ label, on }) => [label, on])).toEqual([
      ["Compare", true],
      ["Bright Home", false],
      ["Apex", false],
    ]);
    expect(body.earned.employers).toEqual([
      expect.objectContaining({
        name: "Bright Home",
        amount: "$2,179",
        lines: ["32 jobs", "$68 a job", "35% share"],
      }),
      expect.objectContaining({
        name: "Apex",
        amount: "$1,147",
        lines: ["15 jobs", "$76 a job", "40% share"],
      }),
    ]);
    expect(body.toSettle?.rows.map(({ title, line, amount }) => [title, line, amount])).toEqual([
      ["You owe Bright Home", "Settle up Friday, December 25", "$310.00"],
      ["Apex owes you", "Settle up Thursday, December 31", "$186.40"],
    ]);
    // Earned, jobs, the balances and November of both, added up.
    expect(JSON.stringify(page)).not.toMatch(/3,326|\b47 jobs|123\.60|496\.40|4,417/);
  });

  it("Given a tech with 1 employer, then there is no Compare", () => {
    const page = pageOf({ [BRIGHT]: december() });

    expect(page.chips).toEqual([]);
    expect(page.body.kind).toBe("month");
    expect(JSON.stringify(page)).not.toContain("Compare");
  });

  it("Given a tap on an employer's chip, then that one's month shows, by its own name", () => {
    const page = pageOf(two(), APEX);

    expect(page.chips.map(({ on }) => on)).toEqual([false, false, true]);
    expect(page.body).toMatchObject({
      kind: "month",
      earned: { title: "$1,147" },
      toSettle: { title: "Apex owes you $186.40" },
    });
  });

  it('Given averages shown as $68 and $76, then the words say "$8 more a job"; with under 3 jobs at one, that half is left out', () => {
    const [bright, apex] = [december(), apexDecember()];
    const titleWith = (one: [number, number], other: [number, number]) =>
      compared(two(jobsAt(bright, ...one), jobsAt(apex, ...other))).earned.title;

    // $7.20 apart, but what shows is $68 and $76.
    expect(titleWith([32, 6840], [15, 7560])).toBe(
      "Bright Home gives you the most work. Apex pays $8 more a job.",
    );
    expect(titleWith([32, 6840], [2, 7560])).toBe("Bright Home gives you the most work.");
    // Each half only when they differ.
    expect(titleWith([32, 6840], [15, 6790])).toBe("Bright Home gives you the most work.");
    expect(titleWith([15, 6840], [15, 7560])).toBe("Apex pays $8 more a job.");
  });

  it('Given types with the same `key`, then they are one row with the best pay marked; under 3 jobs at one, "Too few to compare" and no mark', () => {
    const { sameJob } = compared(two());

    expect(sameJob).toMatchObject({
      topic: "The same job at each",
      title: "Lockout pays $18 more at Apex",
    });
    // Most jobs first; Safe opening is only at Bright Home.
    expect(
      sameJob?.rows.map(({ label, line, cells }) => [label, line, cells.map(({ text }) => text)]),
    ).toEqual([
      ["Lockout", "12 and 6 jobs", ["$51", "$69"]],
      ["Car key", "8 and 3 jobs", ["$71", "$83"]],
      ["Rekey", "6 and 4 jobs", ["$63", "$76"]],
      ["Smart lock install", "Too few to compare", ["$77", "$90"]],
    ]);
    const marks = sameJob?.rows.map(({ cells }) => cells.map(({ marked }) => marked ?? false));
    expect(marks).toEqual([
      [false, true],
      [false, true],
      [false, true],
      [false, false],
    ]);
    // Not by color alone.
    expect(sameJob?.rows[0]?.cells[1]?.markWords).toMatch(/\w/);
  });

  it("Given types with the same `key` and another name at one employer, then they are still one row", () => {
    const apex = apexDecember();
    const rows = apex.jobTypes.rows.map((row) =>
      row.key === "lockout" ? { ...row, name: "Locked out" } : row,
    );

    const { sameJob } = compared(two({}, { jobTypes: { ...apex.jobTypes, rows } }));

    expect(sameJob?.rows).toHaveLength(4);
    expect(sameJob?.rows[0]?.cells.map(({ text }) => text)).toEqual(["$51", "$69"]);
  });

  it("Given 3 employers, then each has its own row and chart, and nothing scrolls sideways", () => {
    const both = compared(two());
    const three = compared({ ...two(), [THIRD]: apexDecember() });

    expect([both.earned.isStacked, three.earned.isStacked]).toEqual([false, true]);
    expect(three.earned.employers.map(({ name }) => name)).toEqual([
      "Bright Home",
      "Apex",
      "Keyway",
    ]);
    expect(three.sameJob?.rows[0]?.cells).toHaveLength(3);
    expect([both.months.charts.length, three.months.charts.length]).toEqual([1, 3]);
    for (const chart of three.months.charts) {
      expect(chart.columns.map(({ bars }) => bars.length)).toEqual([1, 1, 1, 1, 1, 1]);
    }
  });

  it("Given the months of 2 employers, then both are on one scale, each value in words with its employer", () => {
    const [chart] = compared(two()).months.charts;
    const november = chart?.columns[4];

    expect(november?.label).toBe("Nov");
    expect(november?.bars.map(({ size }) => size)).toEqual([1, expect.closeTo(96000 / 345700, 5)]);
    expect(november?.title).toMatch(/Bright Home.*\$3,457.*Apex.*\$960/);
  });
});

describe("the month Compare asks", () => {
  it("Given two employers in different months, then Compare asks both for the earlier one", () => {
    const ahead = december({ month: "2027-01", throughDay: 1 });

    const asked = [
      monthToAsk({ picked: null, answers: [ahead, apexDecember()] }),
      monthToAsk({ picked: null, answers: [apexDecember(), ahead] }),
      monthToAsk({ picked: null, answers: [december(), apexDecember()] }),
      monthToAsk({ picked: "2026-10", answers: [ahead, apexDecember()] }),
    ];

    expect(asked).toEqual(["2026-12", "2026-12", null, "2026-10"]);
  });

  it("Given two employers in different months, then the arrows of Compare still work, whichever is first", () => {
    // Asked for December, the one already in January answers a month that is over.
    const over = { isRunning: false, throughDay: 31, expected: null };

    const months = [two(over), two({}, over)].map((answers) => {
      const page = pageOf(answers);
      return { ...page.month, running: page.running };
    });

    const works = { label: "December", previous: "2026-11", next: null, running: "2026-12" };
    expect(months).toEqual([works, works]);
  });
});
