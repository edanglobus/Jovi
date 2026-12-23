// B26 acceptance, app side: the logic the This month screen calls. The API decides the numbers;
// this only turns them into tiles, offers months and picks the state.
// Spec: agent-os/specs/2026-12-14-2035-monthly-insights
import { type MonthInsights, type MonthNumbers, type MyMonth, monthChoices } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { t } from "../../i18n";
import {
  insightsBusiness,
  insightsLink,
  insightsLookBack,
  insightsQuery,
  insightsState,
  insightTiles,
  myMonthBestDays,
  myMonthJobTypes,
  myMonthLine,
} from "./insights";

const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";

const numbers = (parts: Partial<MonthNumbers> = {}): MonthNumbers => ({
  revenueCents: 0,
  jobsDone: 0,
  jobsCanceled: 0,
  averageCents: null,
  cancelRateBasisPoints: null,
  businessProfitCents: null,
  earningsCents: null,
  ...parts,
});

const insights = (parts: Partial<MonthInsights> = {}): MonthInsights => ({
  timeZone: "America/New_York",
  month: "2026-11",
  scope: "business",
  current: numbers({
    revenueCents: 1842000,
    jobsDone: 142,
    jobsCanceled: 6,
    averageCents: 13000,
    cancelRateBasisPoints: 420,
    businessProfitCents: 987000,
  }),
  previous: numbers({
    revenueCents: 1645000,
    jobsDone: 133,
    jobsCanceled: 7,
    averageCents: 12600,
    cancelRateBasisPoints: 500,
    businessProfitCents: 905000,
  }),
  myMonth: null,
  ...parts,
});

describe("insightTiles", () => {
  it("given the month's numbers for an owner, when This month shows, then tiles show Revenue, Business profit, Jobs, Avg. ticket and Cancel rate, money as dollars and the rate as 4.2%", () => {
    const month = insights();

    const tiles = insightTiles(month);

    expect(tiles.map((tile) => [tile.label, tile.value])).toEqual([
      ["Revenue", "$18,420"],
      ["Business profit", "$9,870"],
      ["Jobs", "142"],
      ["Avg. ticket", "$130"],
      ["Cancel rate", "4.2%"],
    ]);
  });

  it("given the month's numbers for a tech, when This month shows, then My earnings takes the place of Business profit", () => {
    const month = insights({
      scope: "own",
      current: numbers({
        revenueCents: 35000,
        jobsDone: 2,
        jobsCanceled: 1,
        averageCents: 17500,
        cancelRateBasisPoints: 3333,
        earningsCents: 13700,
      }),
      previous: numbers({
        revenueCents: 8000,
        jobsDone: 1,
        averageCents: 8000,
        cancelRateBasisPoints: 0,
        earningsCents: 3200,
      }),
    });

    const tiles = insightTiles(month);

    expect(tiles.map((tile) => [tile.label, tile.value])).toEqual([
      ["Revenue", "$350"],
      ["My earnings", "$137"],
      ["Jobs", "2"],
      ["Avg. ticket", "$175"],
      ["Cancel rate", "33.3%"],
    ]);
  });

  it("given this month and last month, when a tile shows, then it shows the change against last month: up or down by money, count, or 0.8 pt for the cancel rate", () => {
    const month = insights();

    const tiles = insightTiles(month);

    expect(tiles.map((tile) => tile.change)).toEqual([
      { direction: "up", text: "$1,970" },
      { direction: "up", text: "$820" },
      { direction: "up", text: "9" },
      { direction: "up", text: "$4" },
      { direction: "down", text: "0.8 pt" },
    ]);
  });

  it("given last month has no value, when a tile shows, then it shows no change", () => {
    const month = insights({
      previous: numbers({ revenueCents: 0, jobsDone: 0, businessProfitCents: 0 }),
    });

    const tiles = insightTiles(month);

    const byLabel = Object.fromEntries(tiles.map((tile) => [tile.label, tile.change]));
    expect(byLabel["Avg. ticket"]).toBeNull();
    expect(byLabel["Cancel rate"]).toBeNull();
    expect(byLabel.Revenue).toEqual({ direction: "up", text: "$18,420" });
  });
});

describe("monthChoices", () => {
  it("given the month picker, when it opens, then it offers the current month and the 11 before it", () => {
    const current = "2026-03";

    const choices = monthChoices(current);

    expect(choices).toEqual([
      "2026-03",
      "2026-02",
      "2026-01",
      "2025-12",
      "2025-11",
      "2025-10",
      "2025-09",
      "2025-08",
      "2025-07",
      "2025-06",
      "2025-05",
      "2025-04",
    ]);
  });

  it("given a month chosen in the picker, when it is read, then the call asks that month; with none chosen it asks the business's current month", () => {
    const chosen = "2026-09";

    const withMonth = insightsQuery(BUSINESS, chosen);
    const withNone = insightsQuery(BUSINESS, null);

    expect(withMonth).toEqual({ businessId: BUSINESS, month: "2026-09" });
    expect(withNone).toEqual({ businessId: BUSINESS });
  });
});

describe("insightsState", () => {
  it("given no job closed in the month, when This month shows, then it shows the empty state with No closed jobs in this period and Change date range", () => {
    const month = insights({ current: numbers({ businessProfitCents: 0 }) });

    const state = insightsState({ isPending: false, data: month, errorCode: null, offline: false });

    expect(state).toBe("empty");
    expect(t("insights.empty")).toBe("No closed jobs in this period");
    expect(t("insights.changeRange")).toBe("Change date range");
  });

  it("given the month is loading, when This month shows, then it shows the loading state", () => {
    const query = { isPending: true, data: undefined, errorCode: null, offline: false };

    const state = insightsState(query);

    expect(state).toBe("loading");
  });

  it("given the month failed to load, when This month shows, then it shows the retry state", () => {
    const query = {
      isPending: false,
      data: undefined,
      errorCode: "internal_error",
      offline: false,
    };

    const state = insightsState(query);

    expect(state).toBe("failed");
  });

  it("given the phone is offline, when This month shows, then it shows the offline state", () => {
    const query = {
      isPending: false,
      data: undefined,
      errorCode: "service_unavailable",
      offline: true,
    };

    const state = insightsState(query);

    expect(state).toBe("offline");
  });

  it("given a failed reload, when This month shows, then it keeps the last numbers read", () => {
    const query = {
      isPending: false,
      data: insights(),
      errorCode: "service_unavailable",
      offline: true,
    };

    const state = insightsState(query);

    expect(state).toBe("ready");
  });

  it("given a reload that answers 404 (access gone), when This month shows, then the last numbers go too", () => {
    const query = { isPending: false, data: insights(), errorCode: "not_found", offline: false };

    const state = insightsState(query);

    expect(state).toBe("gone");
  });
});

// B139 acceptance: the Money tab link to This month.
// Spec: agent-os/specs/2026-12-14-2141-insights-link
describe("Money This month link (B139)", () => {
  const A = "0193b6a0-7c00-7000-8000-00000000000a";
  const B = "0193b6a0-7c00-7000-8000-00000000000b";

  it("shows a This month link to an owner in a business", () => {
    const businesses = { [A]: ["job.create", "money.view"] } as never;

    const link = insightsLink(businesses);

    expect(link).not.toBeNull();
  });

  it("shows the This month link to a tech in a business too", () => {
    const businesses = { [A]: ["job.view_own"] } as never;

    const link = insightsLink(businesses);

    expect(link).not.toBeNull();
  });

  it("shows no This month link to a person in no business", () => {
    const link = insightsLink({});

    expect(link).toBeNull();
  });

  it("opens the Monthly insights route /insights when tapped", () => {
    const businesses = { [A]: [] } as never;

    const link = insightsLink(businesses);

    expect(link?.href).toBe("/insights");
  });

  it("uses the same business as the This month screen for a person in two businesses", () => {
    const businesses = { [B]: [], [A]: [] } as never;

    const link = insightsLink(businesses);

    expect(link).not.toBeNull();
    expect(insightsBusiness(businesses)).toBe(A);
    expect(link).toEqual({ href: "/insights" });
  });
});

// B144 acceptance: Tech "My month". Spec: agent-os/specs/2026-12-15-0019-tech-my-month
const myMonthOf = (parts: Partial<MyMonth> = {}): MyMonth => ({
  averageEarningsCents: 9600,
  bestDays: [0, 0, 0, 0, 0, 0, 0],
  byJobType: [],
  ...parts,
});

const ownMonth = (
  current: Partial<MonthNumbers>,
  previous: Partial<MonthNumbers>,
  my?: Partial<MyMonth>,
) =>
  insights({
    month: "2026-11",
    scope: "own",
    current: numbers({ jobsDone: 41, ...current }),
    previous: numbers(previous),
    myMonth: myMonthOf(my),
  });

describe("myMonthLine", () => {
  it("given scope own, when This month shows, then it shows You earned with the month's earnings in whole dollars", () => {
    const month = ownMonth({ earningsCents: 396000 }, { earningsCents: 366700 });

    const line = myMonthLine(month);

    expect(line.earned).toBe("$3,960");
    expect(t("insights.youEarned")).toBe("You earned");
  });

  it("given earnings of $3,960 this month and $3,667 last month, 41 jobs done and an average of 9600 cents, when the line shows, then it reads ↑ 8% vs October · 41 jobs · $96 average", () => {
    const month = ownMonth({ earningsCents: 396000 }, { earningsCents: 366700 });

    const line = myMonthLine(month);

    expect(line.text).toBe("↑ 8% vs October · 41 jobs · $96 average");
    expect(line.change?.direction).toBe("up");
  });

  it("given last month's earnings are 0, when the line shows, then it leaves out the % part and shows jobs and average", () => {
    const month = ownMonth({ earningsCents: 396000 }, { earningsCents: 0 });

    const line = myMonthLine(month);

    expect(line.text).toBe("41 jobs · $96 average");
    expect(line.change).toBeNull();
  });

  it("given last month has no earnings value (null), when the line shows, then it leaves out the % part", () => {
    const month = ownMonth({ earningsCents: 396000 }, { earningsCents: null });

    expect(myMonthLine(month).text).toBe("41 jobs · $96 average");
  });

  it("given earnings lower than last month, when the line shows, then it shows ↓ with the % in the danger direction", () => {
    const month = ownMonth({ earningsCents: 300000 }, { earningsCents: 400000 });

    const line = myMonthLine(month);

    expect(line.text).toBe("↓ 25% vs October · 41 jobs · $96 average");
    expect(line.change?.direction).toBe("down");
  });

  it("given earnings lower than last month, when the line shows, then only the % part is its own danger piece and the rest stays plain", () => {
    const month = ownMonth({ earningsCents: 300000 }, { earningsCents: 400000 });

    const line = myMonthLine(month);

    expect(line.change).toEqual({ text: "↓ 25% vs October", direction: "down", danger: true });
    expect(line.rest).toBe("41 jobs · $96 average");
  });

  it("given earnings higher than last month, when the line shows, then the % part is not coloured", () => {
    const month = ownMonth({ earningsCents: 396000 }, { earningsCents: 366700 });

    expect(myMonthLine(month).change?.danger).toBe(false);
  });

  it("given earnings equal to last month, when the line shows, then it says Same as October", () => {
    const month = ownMonth({ earningsCents: 366700 }, { earningsCents: 366700 });

    const line = myMonthLine(month);

    expect(line.text).toBe("Same as October · 41 jobs · $96 average");
    expect(line.change?.direction).toBe("same");
  });

  it("given a change of 12.5%, when the line shows, then the percent rounds half up to 13", () => {
    const month = ownMonth({ earningsCents: 900 }, { earningsCents: 800 });

    expect(myMonthLine(month).text).toContain("↑ 13% vs October");
  });

  it("given no average (no job done), when the line shows, then the average part is left out", () => {
    const month = ownMonth(
      { earningsCents: 0, jobsDone: 0 },
      { earningsCents: 0 },
      { averageEarningsCents: null },
    );

    expect(myMonthLine(month).text).toBe("0 jobs");
  });
});

describe("myMonthBestDays", () => {
  it("given best days with Saturday highest, when Best days shows, then 7 bars M to S show with Saturday highlighted and Saturday paid the most", () => {
    const days = myMonthBestDays([1000, 2000, 0, 500, 0, 9000, 0]);

    expect(days.bars.map((bar) => bar.label)).toEqual(["M", "T", "W", "T", "F", "S", "S"]);
    expect(days.bars.map((bar) => bar.highlighted)).toEqual([
      false,
      false,
      false,
      false,
      false,
      true,
      false,
    ]);
    expect(days.subtitle).toBe("Saturday paid the most");
  });

  it("given two days tie for highest, when Best days shows, then the earlier day is highlighted", () => {
    const days = myMonthBestDays([0, 5000, 0, 5000, 0, 0, 0]);

    expect(days.bars.filter((bar) => bar.highlighted)).toHaveLength(1);
    expect(days.bars[1]?.highlighted).toBe(true);
    expect(days.subtitle).toBe("Tuesday paid the most");
  });

  it("given every day is 0, when Best days shows, then no bar is highlighted and no paid the most line shows", () => {
    const days = myMonthBestDays([0, 0, 0, 0, 0, 0, 0]);

    expect(days.bars.some((bar) => bar.highlighted)).toBe(false);
    expect(days.subtitle).toBeNull();
  });

  it("given best days, when the bars show, then each bar's length is relative to the highest day", () => {
    const days = myMonthBestDays([0, 5000, 0, 0, 0, 10000, 0]);

    expect(days.bars.map((bar) => bar.ratio)).toEqual([0, 0.5, 0, 0, 0, 1, 0]);
  });
});

describe("myMonthJobTypes", () => {
  it("given earnings by job type, when the card shows, then each type shows its name and dollars, with a bar relative to the top type", () => {
    const rows = myMonthJobTypes([
      {
        jobTypeId: "0193b6a0-7c00-7000-8000-0000000000e1",
        name: "Car lockout",
        earningsCents: 200000,
      },
      { jobTypeId: "0193b6a0-7c00-7000-8000-0000000000e2", name: "Rekey", earningsCents: 50000 },
    ]);

    expect(rows.map((row) => [row.name, row.value, row.ratio])).toEqual([
      ["Car lockout", "$2,000", 1],
      ["Rekey", "$500", 0.25],
    ]);
  });

  it("given no job type, when the card shows, then there are no rows", () => {
    expect(myMonthJobTypes([])).toEqual([]);
  });
});

describe("insightsState for My month", () => {
  it("given scope business, when This month shows, then the owner tiles show as before", () => {
    const tiles = insightTiles(insights());

    expect(tiles.map((tile) => tile.label)).toEqual([
      "Revenue",
      "Business profit",
      "Jobs",
      "Avg. ticket",
      "Cancel rate",
    ]);
  });

  it("given no job closed in the month, when My month shows, then the empty state shows", () => {
    const data = ownMonth({ jobsDone: 0, jobsCanceled: 0, earningsCents: 0 }, {});

    const state = insightsState({ isPending: false, data, errorCode: null, offline: false });

    expect(state).toBe("empty");
  });

  it("given loading, failed or offline, when My month shows, then the B26 states show", () => {
    const base = { data: undefined, errorCode: null };

    expect(insightsState({ ...base, isPending: true, offline: false })).toBe("loading");
    expect(insightsState({ ...base, isPending: false, offline: false })).toBe("failed");
    expect(insightsState({ ...base, isPending: false, offline: true })).toBe("offline");
  });
});

// Spec: agent-os/specs/2026-12-23-1433-phone-money-v4 (B381). Assumed: each feature gives its Look
// back row as { id, title, line, icon, href } or null; here insightsLookBack(businesses).
describe("This month in Look back (B381)", () => {
  const A = "0193b6a0-7c00-7000-8000-00000000000a";
  const B = "0193b6a0-7c00-7000-8000-00000000000b";

  it('Given `analytics.view_all` in the business This month shows, then its line reads "Income, profit, best job types"; without it, "Your earnings and best job types"', () => {
    const owner = insightsLookBack({ [A]: ["analytics.view_all"] });
    const tech = insightsLookBack({ [A]: ["balance.view_own"] });
    // This month shows the first business by id: the right in the other one doesn't count.
    const other = insightsLookBack({ [B]: ["analytics.view_all"], [A]: ["balance.view_own"] });

    expect(owner).toMatchObject({ title: "This month", line: "Income, profit, best job types" });
    expect(tech?.line).toBe("Your earnings and best job types");
    expect(other?.line).toBe("Your earnings and best job types");
  });

  it("Given an owner, then This month opens the screen it opened before; a person in no business has no row", () => {
    const row = insightsLookBack({ [A]: ["analytics.view_all"] });

    expect(row).toMatchObject({ icon: "chart", href: "/insights" });
    expect(insightsLookBack({})).toBeNull();
  });
});
