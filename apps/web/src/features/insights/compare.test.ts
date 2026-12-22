// Spec: agent-os/specs/2026-12-15-1050-compare-months (Months, Cards and difference, This month
// chips). Page logic in plain .ts, tested in node. Assumed shape:
// - `compareMonths(search, current)`: the URL search (`month`, `with`) and the business's current
//   month (yyyy-mm) give `{ month, with }`, both yyyy-mm
// - `compareHref(month, with)`: "/insights/compare?month=2026-11&with=2026-10"
// - `compareCards(a, b)`, each side `{ month, numbers }` (numbers: the answer's `current`), gives
//   `{ a, b, difference }`, each `{ title, subtitle, rows }`; `subtitle` is a string or null; rows
//   are in design order (Revenue, Business profit, Jobs, Avg. ticket, Cancel rate), each
//   `{ key, label, value }`; Difference rows also carry `news`: "good", "bad" or "none"
// - `difference` is exported from `insights.ts` and used by both the tiles and `compare.ts`

import { readFileSync } from "node:fs";
import type { MonthInsights, MonthNumbers } from "@jovi/shared";
import { PRODUCT_NAME } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import {
  compareCards,
  compareExportAsk,
  compareFileName,
  compareHref,
  compareMonths,
  fullYearHref,
} from "./compare";
import * as insights from "./insights";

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

// Design Compare periods, column B (November 2025).
const lastYear = (parts: Partial<MonthNumbers> = {}) =>
  numbers({
    revenueCents: 1295000,
    businessProfitCents: 661000,
    jobsDone: 104,
    averageCents: 12500,
    cancelRateBasisPoints: 590,
    ...parts,
  });

const side = (month: string, parts: MonthNumbers = numbers()) => ({ month, numbers: parts });

const values = (card: { rows: { value: string }[] }) => card.rows.map((row) => row.value);
const news = (card: { rows: { news?: string }[] }) => card.rows.map((row) => row.news);

describe("compare months", () => {
  it("Given `/insights/compare` with no search, when the business's current month is 2026-12, then it compares December 2026 with December 2025", () => {
    const search = {};

    const months = compareMonths(search, "2026-12");

    expect(months).toEqual({ month: "2026-12", with: "2025-12" });
  });

  it("Given a `with` that is not `yyyy-mm`, when the page reads the search, then B is A's same month last year; given a wrong `month`, A is the business's current month", () => {
    const wrongWith = [{ with: "nope" }, { with: "2026-13" }, { with: 2025 }, { with: "2025-1" }];
    const wrongMonth = [{ month: "soon" }, { month: "2026-00" }, { month: 202611 }];

    const fromWrongWith = wrongWith.map((one) =>
      compareMonths({ month: "2026-11", ...one }, "2026-12"),
    );
    const fromWrongMonth = wrongMonth.map((one) =>
      compareMonths({ ...one, with: "2026-10" }, "2026-12"),
    );

    for (const months of fromWrongWith)
      expect(months).toEqual({ month: "2026-11", with: "2025-11" });
    for (const months of fromWrongMonth)
      expect(months).toEqual({ month: "2026-12", with: "2026-10" });
  });

  it('Given the owner picks October 2026 in the B chip, when the URL changes, then `with` is 2026-10 and B\'s card reads "October 2026"', () => {
    const months = compareMonths({ month: "2026-11", with: "2026-10" }, "2026-12");

    const cards = compareCards(side(months.month), side(months.with));

    expect(months.with).toBe("2026-10");
    expect(cards.b.title).toBe("October 2026");
  });
});

describe("compare cards and difference", () => {
  it('Given A revenue 1842000, profit 987000, 142 jobs, average 12972, cancel rate 420, when card A shows, then it reads "$18,420", "$9,870", "142", "$130", "4.2%" under "November 2026"', () => {
    const a = side("2026-11");

    const cards = compareCards(a, side("2025-11", lastYear()));

    expect(cards.a.title).toBe("November 2026");
    expect(cards.a.rows.map((row) => row.label)).toEqual([
      "Revenue",
      "Business profit",
      "Jobs",
      "Avg. ticket",
      "Cancel rate",
    ]);
    expect(values(cards.a)).toEqual(["$18,420", "$9,870", "142", "$130", "4.2%"]);
  });

  it('Given B is A\'s same month last year, when the cards show, then A\'s subtitle reads "This year", B\'s "Last year" and the Difference subtitle "November 2026 vs 2025"', () => {
    const b = side("2025-11", lastYear());

    const cards = compareCards(side("2026-11"), b);

    expect(cards.a.subtitle).toBe("This year");
    expect(cards.b.subtitle).toBe("Last year");
    expect(cards.difference.title).toBe("Difference");
    expect(cards.difference.subtitle).toBe("November 2026 vs 2025");
  });

  it('Given B is October 2026 and A November 2026, when the cards show, then A and B have no subtitle and the Difference subtitle reads "November 2026 vs October 2026"', () => {
    const b = side("2026-10", lastYear());

    const cards = compareCards(side("2026-11"), b);

    expect(cards.a.subtitle).toBeNull();
    expect(cards.b.subtitle).toBeNull();
    expect(cards.difference.subtitle).toBe("November 2026 vs October 2026");
  });

  it('Given B revenue 1295000, profit 661000, 104 jobs, average 12500, cancel rate 590, when the Difference shows, then it reads "+42%", "+49%", "+38", "+$5", "−1.7 pt", all as good news', () => {
    const b = side("2025-11", lastYear());

    const cards = compareCards(side("2026-11"), b);

    expect(values(cards.difference)).toEqual(["+42%", "+49%", "+38", "+$5", "−1.7 pt"]);
    expect(news(cards.difference)).toEqual(["good", "good", "good", "good", "good"]);
  });

  it('Given A\'s revenue lower than B\'s or A\'s cancel rate higher, when the Difference shows, then revenue reads with "−" as bad news and cancel rate with "+" as bad news', () => {
    const a = side("2026-11", lastYear());
    const b = side("2025-11", numbers());

    const cards = compareCards(a, b);
    const revenue = cards.difference.rows[0];
    const cancel = cards.difference.rows[4];

    expect(revenue).toMatchObject({ value: "−30%", news: "bad" });
    expect(cancel).toMatchObject({ value: "+1.7 pt", news: "bad" });
  });

  it('Given the same value in both months, when the Difference shows, then it reads "Same"', () => {
    const a = side("2026-11");

    const cards = compareCards(a, side("2026-11"));

    expect(values(cards.difference)).toEqual(["Same", "Same", "Same", "Same", "Same"]);
    expect(news(cards.difference)).toEqual(["none", "none", "none", "none", "none"]);
  });

  it('Given B\'s revenue 0, or a null average or cancel rate in either month, when the Difference shows, then that line reads "—"', () => {
    const noRevenueBefore = compareCards(
      side("2026-11"),
      side("2025-11", lastYear({ revenueCents: 0 })),
    );
    const nullInA = compareCards(
      side("2026-11", numbers({ averageCents: null, cancelRateBasisPoints: null })),
      side("2025-11", lastYear()),
    );
    const nullInB = compareCards(
      side("2026-11"),
      side("2025-11", lastYear({ averageCents: null, cancelRateBasisPoints: null })),
    );

    expect(noRevenueBefore.difference.rows[0]?.value).toBe("—");
    expect(values(nullInA.difference).slice(3)).toEqual(["—", "—"]);
    expect(values(nullInB.difference).slice(3)).toEqual(["—", "—"]);
  });

  it("Given the This month change line and the Difference, when they show the same two months, then both come from one `difference` function (the B106 tile tests still pass)", () => {
    const month: MonthInsights = {
      timeZone: "America/Chicago",
      month: "2026-11",
      scope: "business",
      current: numbers(),
      previous: lastYear(),
      myMonth: null,
    };
    const source = (name: string) => readFileSync(new URL(`./${name}`, import.meta.url), "utf8");

    const tiles = insights.insightTiles(month);
    const cards = compareCards(side("2026-11"), side("2026-10", lastYear()));

    expect(typeof (insights as Record<string, unknown>).difference).toBe("function");
    expect(source("compare.ts")).toMatch(/\bdifference\b[^;]*from "\.\/insights"/s);
    expect(source("insights.ts")).not.toMatch(/function changeOf\b/);
    expect(tiles.map((tile) => tile.change?.news)).toEqual(news(cards.difference));
  });
});

describe("this month chips", () => {
  it('Given This month shows November 2026, when the chips show, then "vs Oct" links to `/insights/compare?month=2026-11&with=2026-10` and "Compare…" to `/insights/compare?month=2026-11&with=2025-11`', () => {
    const shown = "2026-11";

    const lastMonth = compareHref(shown, "2026-10");
    const sameMonthLastYear = compareHref(shown, "2025-11");

    expect(lastMonth).toBe("/insights/compare?month=2026-11&with=2026-10");
    expect(sameMonthLastYear).toBe("/insights/compare?month=2026-11&with=2025-11");
  });
});

// Spec: agent-os/specs/2026-12-18-2130-compare-export (B239). Assumed shape:
// - `compareExportAsk(businessId, months)`: the ask `useExport` takes, `{ body, fileName }` with
//   body `{ businessId, month, with }` for `exportCompare`; null when both months are the same
// - `compareFileName(months, jobs)`: the file name; `fullYearHref(month)`: the archive's year view
describe("compare export and full year", () => {
  const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";

  it(`CE12. Given months 2026-11 and 2025-11, when the export is asked, then \`exportCompare\` gets the business id, month 2026-11 and with 2025-11, and the file is "${PRODUCT_NAME} · Nov 2026 vs Nov 2025 · 246 jobs.xlsx"`, () => {
    const months = { month: "2026-11", with: "2025-11" };

    const ask = compareExportAsk(BUSINESS, months);

    expect(ask?.body).toEqual({ businessId: BUSINESS, month: "2026-11", with: "2025-11" });
    expect(ask?.fileName(246)).toBe(`${PRODUCT_NAME} · Nov 2026 vs Nov 2025 · 246 jobs.xlsx`);
    expect(compareFileName(months, 246)).toBe(
      `${PRODUCT_NAME} · Nov 2026 vs Nov 2025 · 246 jobs.xlsx`,
    );
    expect(compareFileName(months, 1)).toBe(`${PRODUCT_NAME} · Nov 2026 vs Nov 2025 · 1 job.xlsx`);
  });

  it("CE15. Given both months are the same, when the export ask is built, then there is none, so Export to Excel is off", () => {
    const ask = compareExportAsk(BUSINESS, { month: "2026-11", with: "2026-11" });

    expect(ask).toBeNull();
  });

  it('CE17. Given month A is 2026-11, when the Full year chip shows, then it links to "/insights/history?year=2026"', () => {
    const href = fullYearHref("2026-11");

    expect(href).toBe("/insights/history?year=2026");
  });

  it("CE18. Given month A is 2025-03 and B is 2026-03, when Full year is pressed, then the archive opens at year 2025", () => {
    const months = compareMonths({ month: "2025-03", with: "2026-03" }, "2026-12");

    const href = fullYearHref(months.month);

    expect(href).toBe("/insights/history?year=2025");
  });
});
