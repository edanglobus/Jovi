// Spec: agent-os/specs/2026-12-15-0555-web-insights (Tiles). Page logic in plain .ts, tested in
// node. Assumed shape: `insightTiles(month)` gives five tiles in design order (Revenue, Business
// profit, Jobs, Avg. ticket, Cancel rate), each `{ key, label, value, change }`, where `change` is
// null or `{ text, news }` and `news` is "good", "bad" or "none" (no colour).
import type { MonthInsights, MonthNumbers } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { insightsQuery, insightsSearch, insightTiles } from "./insights";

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

const month = (
  current: Partial<MonthNumbers> = {},
  previous: Partial<MonthNumbers> = {},
): MonthInsights => ({
  timeZone: "America/Chicago",
  month: "2026-11",
  scope: "business",
  current: numbers(current),
  previous: numbers(previous),
  myMonth: null,
});

const tile = (insights: MonthInsights, label: string) => {
  const found = insightTiles(insights).find((one) => one.label === label);
  if (!found) throw new Error(`no tile ${label}`);
  return found;
};

describe("insights tiles", () => {
  it('Given revenue 1842000, profit 987000, 142 jobs done, average 12972 and cancel rate 420, when the tiles show, then they read Revenue "$18,420", Business profit "$9,870", Jobs "142", Avg. ticket "$130", Cancel rate "4.2%"', () => {
    const insights = month();

    const tiles = insightTiles(insights);

    expect(tiles.map((one) => [one.label, one.value])).toEqual([
      ["Revenue", "$18,420"],
      ["Business profit", "$9,870"],
      ["Jobs", "142"],
      ["Avg. ticket", "$130"],
      ["Cancel rate", "4.2%"],
    ]);
  });

  it("Given last month's revenue 1644600 and this month's 1842000, when the Revenue tile shows, then its change line reads \"↑ 12% vs Oct\"", () => {
    const insights = month({ revenueCents: 1842000 }, { revenueCents: 1644600 });

    const revenue = tile(insights, "Revenue");

    expect(revenue.change).toEqual({ text: "↑ 12% vs Oct", news: "good" });
  });

  it("Given last month's revenue 0 or a profit of null, when the tile shows, then it has no change line", () => {
    const noRevenueBefore = month({}, { revenueCents: 0 });
    const noProfit = month({ businessProfitCents: null }, {});

    const revenue = tile(noRevenueBefore, "Revenue");
    const profit = tile(noProfit, "Business profit");

    expect(revenue.change).toBeNull();
    expect(profit.change).toBeNull();
  });

  it('Given 133 jobs last month and 142 now, when the Jobs tile shows, then it reads "↑ 9"; given an average $4 higher, Avg. ticket reads "↑ $4"', () => {
    const insights = month(
      { jobsDone: 142, averageCents: 12972 },
      { jobsDone: 133, averageCents: 12572 },
    );

    const jobs = tile(insights, "Jobs");
    const average = tile(insights, "Avg. ticket");

    expect(jobs.change?.text).toBe("↑ 9");
    expect(average.change?.text).toBe("↑ $4");
  });

  it('Given a cancel rate of 340 last month and 420 now, when the tile shows, then it reads "↑ 0.8 pt" marked as bad news; given a drop, it reads "↓" marked as good news', () => {
    const rise = month({ cancelRateBasisPoints: 420 }, { cancelRateBasisPoints: 340 });
    const drop = month({ cancelRateBasisPoints: 340 }, { cancelRateBasisPoints: 420 });

    const up = tile(rise, "Cancel rate");
    const down = tile(drop, "Cancel rate");

    expect(up.change).toEqual({ text: "↑ 0.8 pt", news: "bad" });
    expect(down.change?.text).toBe("↓ 0.8 pt");
    expect(down.change?.news).toBe("good");
  });

  it('Given the same value in both months, when a tile shows, then it reads "Same as Oct"', () => {
    const insights = month();

    const tiles = insightTiles(insights);

    for (const one of tiles) {
      expect(one.change, one.label).toEqual({ text: "Same as Oct", news: "none" });
    }
  });

  it('Given average and cancel rate null (no job closed), when the tiles show, then they read "—"', () => {
    const insights = month({
      revenueCents: 0,
      jobsDone: 0,
      jobsCanceled: 0,
      averageCents: null,
      cancelRateBasisPoints: null,
    });

    const average = tile(insights, "Avg. ticket");
    const cancel = tile(insights, "Cancel rate");

    expect(average.value).toBe("—");
    expect(cancel.value).toBe("—");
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
