// Spec: agent-os/specs/2026-12-15-0555-web-insights. Page logic in plain .ts, tested in node. The five
// tiles left with B460; their rules live on in `difference` and `showNumber`, which Compare uses.
import { describe, expect, it } from "vitest";
import { difference, insightsQuery, numberRows, showNumber } from "./insights";
import { insightsSearch } from "./url";

describe("the difference between two months", () => {
  it("Given the five numbers of a month, then they read Revenue $18,420, Business profit $9,870, Jobs 142, Avg. ticket $130, Cancel rate 4.2%; none reads —", () => {
    const month = {
      revenueCents: 1842000,
      jobsDone: 142,
      jobsCanceled: 6,
      averageCents: 12972,
      cancelRateBasisPoints: 420,
      businessProfitCents: 987000,
      earningsCents: null,
    };

    expect(
      numberRows().map(({ key, label, kind }) => [label, showNumber(kind, month[key])]),
    ).toEqual([
      ["Revenue", "$18,420"],
      ["Business profit", "$9,870"],
      ["Jobs", "142"],
      ["Avg. ticket", "$130"],
      ["Cancel rate", "4.2%"],
    ]);
    expect(showNumber("money", null)).toBe("—");
    expect(showNumber("rate", null)).toBe("—");
  });

  it("Given revenue 1644600 and then 1842000, then it is up 12%, good news", () => {
    expect(difference("percent", 1842000, 1644600)).toEqual({
      amount: "12%",
      way: "up",
      news: "good",
    });
  });

  it("Given a month before of 0, or no value in either month, then there is no difference", () => {
    expect(difference("percent", 1842000, 0)).toBeNull();
    expect(difference("percent", null, 987000)).toBeNull();
    expect(difference("money", 12972, null)).toBeNull();
  });

  it("Given 133 jobs and then 142, or an average $4 higher, then the amount is 9 and $4", () => {
    expect(difference("count", 142, 133)?.amount).toBe("9");
    expect(difference("money", 12972, 12572)?.amount).toBe("$4");
  });

  it("Given a cancel rate of 340 and then 420, then it is up 0.8 pt, bad news; a drop is good news", () => {
    expect(difference("rate", 420, 340)).toEqual({ amount: "0.8 pt", way: "up", news: "bad" });
    expect(difference("rate", 340, 420)).toEqual({ amount: "0.8 pt", way: "down", news: "good" });
  });

  it("Given the same value in both months, then it is the same, no news", () => {
    for (const { kind } of numberRows()) {
      expect(difference(kind, 420, 420), kind).toEqual({ amount: "", way: "same", news: "none" });
    }
  });
});

// Spec: agent-os/specs/2026-12-15-1520-monthly-archive-web (Open a month). Assumed shape:
// `insightsSearch(search)` is the `/insights` route's search: `{ month }` only when `month` is a
// `yyyy-mm` month, else `{}` (the business's current month).
describe("insights search", () => {
  it("Given `/insights` with no `month` or a `month` that is not `yyyy-mm`, when This month asks, then it asks with no month (the business's current month)", () => {
    const wrong = [
      {},
      { month: "soon" },
      { month: "2026-13" },
      { month: "2026-1" },
      { month: 202611 },
    ];

    const read = wrong.map((search) => insightsSearch(search));

    for (const search of read) expect(search).toEqual({});
  });

  it('Given `/insights?month=2026-11`, when This month asks, then `getMonthInsights` gets month 2026-11 and the title reads "November 2026"', () => {
    const search = { month: "2026-11" };

    const read = insightsSearch(search);

    expect(read).toEqual({ month: "2026-11" });
    expect(insightsQuery("b", read.month ?? null)).toEqual({ businessId: "b", month: "2026-11" });
  });
});
