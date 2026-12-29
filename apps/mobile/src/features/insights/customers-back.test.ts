// Spec: agent-os/specs/2026-12-26-1610-phone-customers-back (B465, phone half): the row on Insights, the page Customers
// who come back and the page Call again. The real routes, screens and hooks run on a fake API, so nothing is assumed
// of customers-back.ts but what the pages show. The routes are app/insights/customers.tsx and call-again.tsx.
// A card is a ChartCard or GroupCard with a `topic` or `title`; a person is a ListRow, a rate a row of BarList.
// The card with Unpaid and Estimates: money-to-act-on.test.ts. The shared words: owner-screens.test.ts.
import { getMoneyToActOn, type ReturningCustomers } from "@jovi/shared";
import type { QueryClient } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  backToFront,
  bad,
  fakeRoutes,
  good,
  held,
  leave,
  never,
  open,
  type Page,
  seen,
  settle,
  signInAs,
  start,
} from "../../../test/screen.fake";
import InsightsRoute from "../../app/insights/index";
import PartRoute from "../../app/insights/parts/[part]";
import TechRoute from "../../app/insights/techs/[techId]";
import {
  callAgainValue,
  customerNumbers,
  noJobs,
  quiet,
  returningValue,
  sixQuiet,
  techRow,
  typeRow,
} from "./fake-customers";
import {
  CARLOS,
  DANI,
  daniValue,
  decemberValue,
  finishedValue,
  MIKE,
  SMART_LOCK,
  threeJobs,
} from "./fake-owner";

vi.mock("react", async () => (await import("../../../test/screen.fake")).react());
vi.mock("react-native", async () => (await import("../../../test/screen.fake")).reactNative());
vi.mock("react-native-safe-area-context", async () =>
  (await import("../../../test/screen.fake")).safeArea(),
);
vi.mock("@tanstack/react-query", async () =>
  (await import("../../../test/screen.fake")).reactQuery(),
);
vi.mock("@jovi/ui", async () => ({
  ...(await import("../../../test/screen.fake")).ui(),
  HeatGrid: "HeatGrid",
  HeatLegend: "HeatLegend",
  OutlineChart: "OutlineChart",
}));
vi.mock("expo-router", async () => (await import("../../../test/screen.fake")).expoRouter());
vi.mock("expo-linking", async () => (await import("../../../test/screen.fake")).expoLinking());
vi.mock("../appearance", () => ({ useIsNewLook: () => false }));
vi.mock("../auth", async () => (await import("../../../test/screen.fake")).auth());
vi.mock("../shell", async () => (await import("../../../test/screen.fake")).shell());
vi.mock("../new-job", async () => (await import("../../../test/screen.fake")).newJob());

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const B = "0193b6a0-7c00-7000-8000-00000000000b";
const OTHER_PERSON = "0193b6a0-7c00-7000-8000-0000000000a2";
const NO_CUSTOMERS = ["analytics.view_all", "job.create", "team.manage"];
const OWNER = [...NO_CUSTOMERS, "customer.view"];
/** Longer than the wait before the one retry of a failed read. */
const RETRIED = 5_000;

const TITLE = "Customers who come back";
const KEPT = "Kept from past customers";
const CALL = "To call again";
const CALL_TODAY = "To call again today";
const SHARE = "New and returning";
const TYPES = "What brings people back";
const TECHS = "By tech on the first job";
const BEST = "Your best customers";
const LOADING = "Loading your numbers…";
const REFUSED = "You can't see Insights here";
const TO_CALL = "6 customers to call again";
const FROM_PAST = "20 of 87 jobs came from past customers";
const MONEY_ROWS = ["$1,240 unpaid", "2 estimates waiting"];
/** In the call again list only, then in the best customers only. */
const QUIET_NAME = "Nina Alvarez";
const BEST_NAME = "Hill Country Rentals";
const PERSONAL = /Nina Alvarez|Oak Hill Realty|Hill Country Rentals|\+?1512555/;
const REFUSALS = [
  ["permission_denied", 403],
  ["no_business", 403],
  ["not_found", 404],
] as const;
const STALE = [
  ["internal_error", 500, "We couldn't get new numbers. These are from before."],
  ["service_unavailable", undefined, "You're offline. These numbers are from before."],
] as const;

const money = getMoneyToActOn.response.schema.parse({
  timeZone: "America/Chicago",
  unpaid: {
    title: { kind: "waiting", totalCents: 124_000, olderCents: 42_000 },
    invoices: 3,
    totalCents: 124_000,
    ages: [
      { age: "week", invoices: 1, totalCents: 50_000 },
      { age: "month", invoices: 1, totalCents: 32_000 },
      { age: "older", invoices: 1, totalCents: 42_000 },
    ],
  },
  estimates: {
    title: { kind: "became_jobs", becameJobs: 6, counted: 10 },
    results: [
      { result: "became_job", estimates: 6, totalCents: 258_000 },
      { result: "waiting", estimates: 2, totalCents: 86_000 },
      { result: "declined", estimates: 2, totalCents: 86_000 },
    ],
  },
});

let api: ReturnType<typeof fakeRoutes>;
type Input = { query?: Record<string, string> };
const monthIn = ({ query }: Input) => query?.month ?? "2026-12";
const answer = (parts: Partial<ReturningCustomers>) => {
  api.routes.getReturningCustomers = (input) => good(returningValue(monthIn(input), parts));
};
const answerList = (...value: Parameters<typeof callAgainValue>) => {
  api.routes.listCallAgain = () => good(callAgainValue(...value));
};
const route = (id: string, answers: () => unknown) => {
  api.routes[id] = answers;
};
const numberAsks = () => api.asked("getReturningCustomers");
const listAsks = () => api.asked("listCallAgain");
const rateWith = (parts: Partial<ReturningCustomers["comeBackRate"]>) =>
  answer({ comeBackRate: { ...returningValue().comeBackRate, ...parts } });
const noJobDone = (): Partial<ReturningCustomers> => ({
  numbers: { cameBack: noJobs, new: noJobs },
  expected: { keptCents: 0, jobsAdded: 0, jobsWithoutPrice: 0 },
  newAndReturning: { ...returningValue().newAndReturning, title: { kind: "no_jobs" } },
  comeBackRate: {
    ...returningValue().comeBackRate,
    firstJobs: 0,
    cameBack: 0,
    rateBasisPoints: null,
    jobTypes: { title: { kind: "no_jobs" }, rows: [] },
    techs: { title: { kind: "no_jobs" }, rows: [] },
  },
  bestCustomers: { title: { kind: "no_jobs" }, rows: [] },
});
const many = (count: number) =>
  Array.from({ length: count }, (_, index) =>
    quiet(index + 1, `Customer ${index + 1}`, 2, "2026-08-20T18:00:00.000Z"),
  );

/** A path in a variable: while a route is not there, only the tests that open it fail. */
async function openRoute(name: "customers" | "call-again", params: Record<string, string> = {}) {
  const path = `../../app/insights/${name}.tsx`;
  const { default: Route } = (await import(/* @vite-ignore */ path)) as { default: unknown };
  return open(Route, params);
}
const openCustomers = (month?: string) => openRoute("customers", month ? { month } : {});
const openCallAgain = () => openRoute("call-again");

type Node = ReturnType<Page["all"]>[number];
const wordsIn = (node: Node | string): string[] =>
  typeof node === "string" ? [node] : node.kids.flatMap(wordsIn);
const nodesIn = (node: Node): Node[] =>
  node.kids.flatMap((kid) => (typeof kid === "string" ? [] : [kid, ...nodesIn(kid)]));
const isCard = ({ type }: Node) => type === "ChartCard" || type === "GroupCard";

/** The card about `topic`; when it has nothing to say its topic is its title. */
const cardOf = (page: Page, topic: string) =>
  page
    .all()
    .find((node) => isCard(node) && (node.props.topic === topic || node.props.title === topic));
const says = (page: Page, topic: string) => cardOf(page, topic)?.props.title;
const inCard = (page: Page, topic: string, type: string) => {
  const card = cardOf(page, topic);
  return card ? nodesIn(card).filter((node) => node.type === type) : [];
};
const chartOf = (page: Page, topic: string, type: string) =>
  inCard(page, topic, type)[0]?.props as Record<string, unknown> | undefined;

const personOf = ({ props }: Node) => [props.title, props.line];
/** Name and line of each person in a card, or on the whole page Call again. */
const people = (page: Page, topic: string) => inCard(page, topic, "ListRow").map(personOf);
const peopleOnPage = (page: Page) =>
  page
    .all()
    .filter(({ type }) => type === "ListRow")
    .map(personOf);
const FIRST_THREE = [
  ["Oak Hill Realty", "4 jobs, last in August"],
  ["Nina Alvarez", "2 jobs, last in July"],
  ["Lakeside Dental", "3 jobs, last in August"],
];

const callButtons = (page: Page) =>
  page
    .all()
    .filter(({ props, ...node }) => props.onPress && wordsIn({ props, ...node }).includes("Call"));
const spoken = ({ props }: Node) => props["aria-label"] ?? props.accessibilityLabel;
async function pressCall(page: Page, index = 0) {
  const button = callButtons(page)[index];
  if (!button) throw new Error(`no Call ${index}: ${page.text()}`);
  (button.props.onPress as () => void)();
  await settle();
}

type Bar = Record<"id" | "label" | "value" | "line", string> & {
  size: number;
  count?: { text: string };
};
/** Name, "7 of 20" and percent of each row; `top` has the names of the strong ones. */
function ratesOf(page: Page, topic: string) {
  const list = chartOf(page, topic, "BarList");
  const rows = (list?.rows ?? []) as Bar[];
  const top = [list?.top ?? []].flat();
  return {
    rows: rows.map(({ label, count, line, value }) => [label, count?.text ?? line, value]),
    sizes: rows.map(({ size }) => size),
    top: rows.filter(({ id }) => top.includes(id)).map(({ label }) => label),
  };
}
const statOf = (page: Page, label: string) => {
  const items = page.parts("StatStrip").flatMap(({ items }) => items as Record<string, string>[]);
  const { value, line } = items.find((one) => one.label === label) ?? {};
  return { value, line };
};

/** The card over Insights' four parts: its band, its note and its rows. */
function actOnCard(page: Page) {
  const node = page
    .all()
    .find((one) => one.type === "GroupCard" && !wordsIn(one).includes("What got away"));
  if (!node) return null;
  const rows = nodesIn(node).filter(({ type }) => type === "ListRow");
  return {
    band: node.props.title,
    note: node.props.note,
    titles: rows.map(({ props }) => props.title),
    lines: rows.map(({ props }) => props.line),
  };
}
/** The third row, as it is on Insights. */
const backRow = (page: Page) => {
  const card = actOnCard(page);
  return card && { title: card.titles[2], line: card.lines[2] };
};
async function rowFor(parts: Partial<ReturningCustomers>) {
  answer(parts);
  const page = await open(InsightsRoute);
  const row = backRow(page);
  await leave();
  return row;
}

/** Where the last press went, as one address. */
function wentTo(): string {
  const to = seen.router.push.mock.calls.at(-1)?.[0] as
    | string
    | { pathname: string; params?: Record<string, string> }
    | undefined;
  if (to === undefined || typeof to === "string") return to ?? "";
  return to.params ? `${to.pathname}?${new URLSearchParams(to.params)}` : to.pathname;
}
/** Everything the phone still holds of the reads. */
const inMemory = () =>
  JSON.stringify(
    (seen.client as QueryClient)
      .getQueryCache()
      .getAll()
      .map(({ state }) => state.data ?? null),
  );

beforeEach(async () => {
  await start("2026-12-22T18:00:00.000Z");
  seen.businesses = { [A]: OWNER };
  api = fakeRoutes({
    getOwnerInsights: ({ query }) =>
      good(
        query?.techId ? daniValue() : query?.month ? finishedValue(query.month) : decemberValue(),
      ),
    getMoneyToActOn: () => good(money),
    getReturningCustomers: (input) => good(returningValue(monthIn(input))),
    listCallAgain: () => good(callAgainValue()),
    listMembers: () => good({ members: [] }),
  });
});
afterEach(async () => {
  await leave();
  vi.useRealTimers();
});

describe("the row on Insights", () => {
  it('Given 6 to call again and 20 of 87 done jobs from past customers, then the third row says "6 customers to call again" and "20 of 87 jobs came from past customers"; given 1, "1 customer to call again"', async () => {
    const six = await rowFor({});
    const one = await rowFor({ callAgain: 1 });

    expect(six).toEqual({ title: "6 customers to call again", line: FROM_PAST });
    expect(one).toEqual({ title: "1 customer to call again", line: FROM_PAST });
  });

  it('Given nobody to call again, then the row says "Customers who come back" with the same line', async () => {
    const row = await rowFor({ callAgain: 0 });

    expect(row).toEqual({ title: TITLE, line: FROM_PAST });
  });

  it('Given a month with no job done, then the row\'s line is "No jobs done to compare"', async () => {
    const row = await rowFor(noJobDone());

    expect(row).toEqual({ title: TO_CALL, line: "No jobs done to compare" });
  });

  it('Given an earlier month, then the row stands under "Today" with no line, as the line is that month\'s', async () => {
    const page = await open(InsightsRoute);

    await page.press("Month before");

    expect(page.text()).toContain("November");
    expect(actOnCard(page)?.band).toBe("Today");
    expect(backRow(page)).toEqual({ title: TO_CALL, line: undefined });
  });

  it("Given a press on the row, then Customers who come back opens on the month Insights shows", async () => {
    const page = await open(InsightsRoute);
    await page.press(TO_CALL);
    const running = wentTo();
    await page.press("Month before");

    await page.press(TO_CALL);

    expect(running).toBe("/insights/customers?month=2026-12");
    expect(wentTo()).toBe("/insights/customers?month=2026-11");
  });

  it("Given another month is picked, then the row's numbers are asked for that month, and the month before never shows under it", async () => {
    const page = await open(InsightsRoute);
    const before = backRow(page);

    const late = held();
    route("getReturningCustomers", late.route);
    await page.press("Month before");
    const waiting = backRow(page);
    late.answer(good(returningValue("2026-11", { callAgain: 4 })));
    await settle();

    expect(before).toEqual({ title: TO_CALL, line: FROM_PAST });
    expect(numberAsks().at(-1)).toEqual({ query: { businessId: A, month: "2026-11" } });
    expect(waiting).toEqual({ title: TITLE, line: LOADING });
    expect(backRow(page)?.title).toBe("4 customers to call again");
  });

  it('Given both reads of the card are on their way, then it has one row, "Loading your numbers…"; given only this one is, then the money rows show and this row says it loads', async () => {
    route("getMoneyToActOn", never);
    route("getReturningCustomers", never);
    const both = actOnCard(await open(InsightsRoute));
    const asked = numberAsks().length;
    await leave();
    // A read that never answers would be shared with the next page.
    (seen.client as QueryClient).clear();
    route("getMoneyToActOn", () => good(money));

    const one = actOnCard(await open(InsightsRoute));

    expect(asked).toBe(1);
    expect(both).toMatchObject({ titles: [LOADING], lines: [undefined] });
    expect(one?.titles).toEqual([...MONEY_ROWS, TITLE]);
    expect(one?.lines[2]).toBe(LOADING);
  });

  it('Given only the money read is on its way, then the card has "Loading your numbers…" in its place with no number of it, and this row under it', async () => {
    route("getMoneyToActOn", never);

    const page = await open(InsightsRoute);
    const card = actOnCard(page);
    await page.press(TO_CALL);

    // No "$0" and no "No customer owes you money" before the answer says so.
    expect(card).toMatchObject({ titles: [LOADING, TO_CALL], lines: [undefined, FROM_PAST] });
    expect(wentTo()).toBe("/insights/customers?month=2026-12");
  });

  it('Given this read fails with nothing read, then the row says "Customers who come back couldn\'t load" with Try again, and the money rows stay', async () => {
    route("getReturningCustomers", () => bad("internal_error", 500));
    const page = await open(InsightsRoute);
    await settle(RETRIED);
    const failed = actOnCard(page);
    const canRetry = page.canPress("Try again");
    answer({});

    await page.press("Try again");

    expect(failed?.titles).toEqual([...MONEY_ROWS, "Customers who come back couldn't load"]);
    expect(canRetry).toBe(true);
    expect(backRow(page)).toEqual({ title: TO_CALL, line: FROM_PAST });
  });

  it("Given the money read fails, then this row stays and still opens its page", async () => {
    route("getMoneyToActOn", () => bad("internal_error", 500));
    const page = await open(InsightsRoute);
    await settle(RETRIED);

    await page.press(TO_CALL);

    expect(actOnCard(page)?.titles).toEqual(["Unpaid money and estimates couldn't load", TO_CALL]);
    expect(wentTo()).toBe("/insights/customers?month=2026-12");
  });

  it.each(STALE)(
    "Given an answer and then a failed read, then the row stays, with the card's line that the numbers are from before (%s)",
    async (code, status, note) => {
      const page = await open(InsightsRoute);
      const fresh = actOnCard(page);

      route("getReturningCustomers", () => bad(code, status));
      await backToFront("screen");
      await settle(RETRIED);

      expect(fresh?.note).toBeUndefined();
      expect(actOnCard(page)).toMatchObject({ titles: [...MONEY_ROWS, TO_CALL], note });
    },
  );

  it("Given fewer than 10 jobs ever, one tech's page or one of the four parts, then the row doesn't show and nothing is asked for it", async () => {
    // Insights itself asks, so "not asked" below means something.
    await open(InsightsRoute);
    const onInsights = numberAsks().length;
    await leave();

    const tech = await open(TechRoute, { techId: DANI });
    const part = await open(PartRoute, { part: "areas" });
    const others = [tech.text(), part.text()];
    await leave();
    route("getOwnerInsights", () => good(decemberValue({ firstJobs: threeJobs })));
    const first = await open(InsightsRoute);

    expect(onInsights).toBe(1);
    expect(numberAsks()).toHaveLength(onInsights);
    expect(listAsks()).toEqual([]);
    expect(first.text()).toContain("3 jobs, $575 charged");
    for (const text of [...others, first.text()]) {
      expect(text).not.toMatch(/call again|come back|past customers/i);
    }
  });
});

describe("Customers who come back: numbers", () => {
  it("Given the page, then its cards stand in the picture's order, and only the first is tinted", async () => {
    const page = await openCustomers();

    // The two numbers have no topic of their own.
    const cards = page
      .all()
      .filter((node) => isCard(node) || node.type === "StatStrip")
      .map(({ type, props }) => (type === "StatStrip" ? type : (props.topic ?? props.title)))
      .filter((topic) => topic !== undefined);
    const tinted = page.parts("ChartCard").filter(({ tint }) => tint);

    expect(page.parts("TabPage")[0]?.title).toBe(TITLE);
    expect(cards).toEqual([KEPT, "StatStrip", CALL, SHARE, TYPES, TECHS, BEST]);
    expect(tinted.map(({ topic }) => topic)).toEqual([KEPT]);
  });

  it('Given a running month with 2 priced booked jobs and 1 without a price, then the first card says "$2,393" and "20 of 87 jobs, and 3 more booked by December 31"; a finished month, or none booked, says only "20 of 87 jobs"', async () => {
    const { keptByDay } = returningValue();
    const cards = [];
    for (const parts of [
      {},
      {
        isRunning: false,
        throughDay: 31,
        expected: null,
        keptByDay: { ...keptByDay, booked: [] },
      },
      { expected: { keptCents: 239_300, jobsAdded: 0, jobsWithoutPrice: 0 } },
    ]) {
      answer(parts);
      const { title, line } = cardOf(await openCustomers(), KEPT)?.props ?? {};
      cards.push({ title, line });
      await leave();
    }

    expect(cards).toEqual([
      { title: "$2,393", line: "20 of 87 jobs, and 3 more booked by December 31" },
      { title: "$2,393", line: "20 of 87 jobs" },
      { title: "$2,393", line: "20 of 87 jobs" },
    ]);
  });

  it("Given kept money below 0, then it shows with a minus", async () => {
    const { numbers } = returningValue();
    answer({ numbers: { ...numbers, cameBack: customerNumbers(20, 424_000, -12_000) } });

    const page = await openCustomers();

    expect(says(page, KEPT)).toBe("-$120");
  });

  it("Given the chart's line, then each point is read aloud with its day and amount", async () => {
    const page = await openCustomers();

    const lines = (chartOf(page, KEPT, "RunningChart")?.lines ?? []) as {
      id: string;
      points: { title: string }[];
    }[];
    const said = lines.map(({ id, points }) => [
      id,
      points.length,
      points[0]?.title,
      points.at(-1)?.title,
    ]);

    expect(said).toEqual([
      ["month", 22, "December 1: $90", "December 22: $2,393"],
      ["booked", 10, "December 22: $2,393", "December 31: $2,630"],
      ["before", 30, "November 1: $80", "November 30: $2,700"],
    ]);
  });

  it('Given averages of $212 and $221, then "Average job" says $212 and "$221 for new"; with no job from past customers "—", and with no new one no line', async () => {
    const { numbers } = returningValue();
    const both = statOf(await openCustomers(), "Average job");
    await leave();
    answer({ numbers: { ...numbers, cameBack: noJobs } });
    const noPast = statOf(await openCustomers(), "Average job");
    await leave();
    answer({ numbers: { ...numbers, new: noJobs } });

    const noNew = statOf(await openCustomers(), "Average job");

    expect(both).toEqual({ value: "$212", line: "$221 for new" });
    expect(noPast).toEqual({ value: "—", line: "$221 for new" });
    expect(noNew).toEqual({ value: "$212", line: undefined });
  });

  it('Given 43 of 193 first jobs, then "Back in 2 months" says 22% and "43 of 193"; with no first job "—" and no line', async () => {
    const some = statOf(await openCustomers(), "Back in 2 months");
    await leave();
    answer({ comeBackRate: noJobDone().comeBackRate });

    const none = statOf(await openCustomers(), "Back in 2 months");

    expect(some).toEqual({ value: "22%", line: "43 of 193" });
    expect(none).toEqual({ value: "—", line: undefined });
  });

  it('Given 2299 basis points, then the title says "23 of every 100 jobs are from past customers" with "same as", "more than" or "fewer than" November, or no month for null', async () => {
    const { newAndReturning } = returningValue();
    const said: unknown[] = [];
    for (const against of ["same", "more", "fewer", null] as const) {
      const title = { kind: "share" as const, shareBasisPoints: 2299, against };
      answer({ newAndReturning: { ...newAndReturning, title } });
      said.push(says(await openCustomers(), SHARE));
      await leave();
    }

    expect(said).toEqual([
      "23 of every 100 jobs are from past customers, same as November",
      "23 of every 100 jobs are from past customers, more than November",
      "23 of every 100 jobs are from past customers, fewer than November",
      "23 of every 100 jobs are from past customers",
    ]);
  });

  it("Given six months, then each column has its came back and new jobs as numbers inside, and both are read aloud with the month", async () => {
    const page = await openCustomers();

    const chart = chartOf(page, SHARE, "ColumnChart");
    const columns = (chart?.columns ?? []) as {
      label: string;
      title: string;
      bars: { number?: string }[];
    }[];

    expect(chart?.isStacked).toBe(true);
    // The first part is at the bottom.
    expect(columns.map(({ label, bars }) => [label, ...bars.map((bar) => bar.number)])).toEqual([
      ["Jul", "20", "62"],
      ["Aug", "30", "68"],
      ["Sep", "23", "63"],
      ["Oct", "31", "66"],
      ["Nov", "24", "81"],
      ["Dec", "20", "67"],
    ]);
    expect(columns[0]?.title).toMatch(/July.*Came back 20.*New 62/);
    expect(columns[5]?.title).toMatch(/December.*Came back 20.*New 67/);
  });

  it("Given a part too low for its number, then it has none, and the column's words still say it", async () => {
    const { newAndReturning } = returningValue();
    const months = newAndReturning.months.map((one, index) =>
      index === 0 ? { ...one, cameBack: 1, new: 0 } : one,
    );
    answer({ newAndReturning: { ...newAndReturning, months } });

    const page = await openCustomers();

    // What has room is ColumnChart's to say: packages/ui/src/owner-insights-charts.test.tsx.
    const [july] = (chartOf(page, SHARE, "ColumnChart")?.columns ?? []) as {
      title: string;
      bars: { size: number }[];
    }[];
    expect(july?.title).toMatch(/July.*Came back 1.*New 0/);
    expect(july?.bars[0]?.size).toBeLessThan(0.02);
    expect(july?.bars[1]?.size ?? 0).toBe(0);
  });
});

describe("Customers who come back: who and what", () => {
  it('Given job types, then the title says "After Smart lock install, 35 of 100 customers come back", each row has "7 of 20", 35% and a bar, and only the best bar is strong', async () => {
    const page = await openCustomers();

    const { rows, sizes, top } = ratesOf(page, TYPES);

    expect(says(page, TYPES)).toBe("After Smart lock install, 35 of 100 customers come back");
    expect(rows).toEqual([
      ["Smart lock install", "7 of 20", "35%"],
      ["Rekey", "15 of 48", "31%"],
      ["Car key", "8 of 42", "19%"],
      ["Lockout", "11 of 69", "16%"],
      ["Safe opening", "2 of 14", "14%"],
    ]);
    expect(sizes[0]).toBe(1);
    for (const size of sizes) expect(size).toBeGreaterThan(0);
    expect(top).toEqual(["Smart lock install"]);
  });

  it('Given techs, then the title says "Customers come back most after Carlos", an erased one is "Removed person" and jobs with no tech are "Unassigned"', async () => {
    rateWith({
      techs: {
        title: { kind: "comes_back_most", techId: CARLOS },
        rows: [
          techRow(CARLOS, "Carlos", 14, 48),
          techRow(MIKE, null, 18, 82),
          techRow(null, null, 11, 63),
        ],
      },
    });

    const page = await openCustomers();

    expect(says(page, TECHS)).toBe("Customers come back most after Carlos");
    expect(ratesOf(page, TECHS)).toMatchObject({
      rows: [
        ["Carlos", "14 of 48", "29%"],
        ["Removed person", "18 of 82", "22%"],
        ["Unassigned", "11 of 63", "17%"],
      ],
      top: ["Carlos"],
    });
  });

  it('Given one tech did every first job, then the title says "Carlos is the only tech with jobs done"', async () => {
    rateWith({
      techs: {
        title: { kind: "one_tech", techId: CARLOS },
        rows: [techRow(CARLOS, "Carlos", 43, 193)],
      },
    });

    const page = await openCustomers();

    expect(says(page, TECHS)).toBe("Carlos is the only tech with jobs done");
  });

  it("Given nobody came back, then those two cards have their rows and no title that names a best one", async () => {
    rateWith({
      firstJobs: 20,
      cameBack: 0,
      rateBasisPoints: 0,
      jobTypes: { title: null, rows: [typeRow(SMART_LOCK, "Smart lock install", 0, 20)] },
      techs: {
        title: null,
        rows: [techRow(CARLOS, "Carlos", 0, 12), techRow(DANI, "Dani", 0, 8)],
      },
    });

    const page = await openCustomers();

    // With nothing to say the topic is the title.
    expect([says(page, TYPES), says(page, TECHS)]).toEqual([TYPES, TECHS]);
    expect(ratesOf(page, TYPES)).toEqual({
      rows: [["Smart lock install", "0 of 20", "0%"]],
      sizes: [0],
      top: [],
    });
    expect(ratesOf(page, TECHS)).toEqual({
      rows: [
        ["Carlos", "0 of 12", "0%"],
        ["Dani", "0 of 8", "0%"],
      ],
      sizes: [0, 0],
      top: [],
    });
  });

  it('Given best customers, then up to 5 rows have name, "9 jobs, last in December" and the amount charged, in the API\'s order, and the title says "Hill Country Rentals used you 9 times"', async () => {
    const page = await openCustomers();

    const rows = inCard(page, BEST, "ListRow").map(({ props }) => [
      props.title,
      props.line,
      props.amount,
    ]);

    expect(says(page, BEST)).toBe("Hill Country Rentals used you 9 times");
    expect(rows).toEqual([
      ["Hill Country Rentals", "9 jobs, last in December", "$2,140"],
      ["Oak Hill Realty", "4 jobs, last in August", "$960"],
      ["Marta Silva", "4 jobs, last in December", "$815"],
      ["Lakeside Dental", "3 jobs, last in August", "$745"],
      ["Ben Carter", "3 jobs, last in November", "$610"],
    ]);
  });

  it("Given the top customer has 2 jobs, then nobody is named, only the topic shows, and the rows stay", async () => {
    const rows = (returningValue().bestCustomers?.rows ?? [])
      .slice(0, 2)
      .map((row) => ({ ...row, jobsDone: 2 }));
    answer({ bestCustomers: { title: { kind: "not_enough_jobs" }, rows } });

    const page = await openCustomers();

    expect(says(page, BEST)).toBe(BEST);
    expect(people(page, BEST)).toEqual([
      ["Hill Country Rentals", "2 jobs, last in December"],
      ["Oak Hill Realty", "2 jobs, last in August"],
    ]);
  });

  it("Given numbers that don't add up, then each still shows as sent: the phone counts no money", async () => {
    const { numbers, comeBackRate } = returningValue();
    answer({
      numbers: {
        cameBack: { jobsDone: 20, chargedCents: 100, keptCents: 777_700, averageCents: 55_500 },
        new: { ...numbers.new, averageCents: 44_400 },
      },
      expected: { keptCents: 1, jobsAdded: 2, jobsWithoutPrice: 1 },
      comeBackRate: { ...comeBackRate, firstJobs: 10, cameBack: 9, rateBasisPoints: 1200 },
    });

    const page = await openCustomers();

    expect(says(page, KEPT)).toBe("$7,777");
    expect(statOf(page, "Average job")).toEqual({ value: "$555", line: "$444 for new" });
    expect(statOf(page, "Back in 2 months")).toEqual({ value: "12%", line: "9 of 10" });
  });
});

describe("Call again", () => {
  it('Given 6 to call again, then the card says "6 good customers went quiet", with the first 3 in the API\'s order and "See all 6", which opens Call again', async () => {
    const page = await openCustomers();
    const card = { title: says(page, CALL), people: people(page, CALL) };

    await page.press("See all 6");

    expect(card).toEqual({ title: "6 good customers went quiet", people: FIRST_THREE });
    expect(wentTo()).toBe("/insights/call-again");
  });

  it('Given 3 or fewer, then all show with no "See all"; given 1, "1 good customer went quiet"', async () => {
    const said = [];
    for (const count of [3, 1]) {
      answer({ callAgain: count });
      answerList(sixQuiet.slice(0, count));
      const page = await openCustomers();
      said.push([says(page, CALL), people(page, CALL), /See (all|the first)/.test(page.text())]);
      await leave();
    }

    expect(said).toEqual([
      ["3 good customers went quiet", FIRST_THREE, false],
      ["1 good customer went quiet", FIRST_THREE.slice(0, 1), false],
    ]);
  });

  it.each(["customers", "call-again"] as const)(
    "Given Call on a customer, on either page, then the phone's dialer opens with their number, and the button is read aloud with their name (%s)",
    async (name) => {
      const page = await openRoute(name);

      await pressCall(page, 1);

      expect(seen.openUrl.mock.calls).toEqual([["tel:+15125550002"]]);
      expect(callButtons(page).slice(0, 2).map(spoken)).toEqual([
        "Call Oak Hill Realty",
        "Call Nina Alvarez",
      ]);
    },
  );

  it.each(["customers", "call-again"] as const)(
    "Given the dialer can't open, then the page says so (%s)",
    async (name) => {
      seen.openUrl.mockRejectedValueOnce(new Error("no dialer"));
      const page = await openRoute(name);
      const before = page.text();

      await pressCall(page);

      expect(before).not.toContain("couldn't open the call");
      expect(page.text()).toContain("This phone couldn't open the call.");
    },
  );

  it('Given the page Call again, then it has every customer of the answer and "A customer leaves this list when you book them a job."', async () => {
    const page = await openCallAgain();

    expect(page.parts("TabPage")[0]?.title).toBe("Call again");
    expect(page.text()).toContain("Used you twice or more, nothing in 3 months");
    expect(peopleOnPage(page)).toEqual([
      ...FIRST_THREE,
      ["Tom Becker", "2 jobs, last in August"],
      ["Maple Street Cafe", "2 jobs, last in July"],
      ["Ray Dunn", "2 jobs, last in June"],
    ]);
    expect(callButtons(page)).toHaveLength(6);
    expect(page.text()).toContain("A customer leaves this list when you book them a job.");
    expect(listAsks()).toEqual([{ query: { businessId: A } }]);
  });

  it('Given 130, then the card\'s link says "See the first 100", and the page has 100 rows and "The first 100 of 130"', async () => {
    answer({ callAgain: 130 });
    answerList(many(100), 130);
    const card = await openCustomers();
    const title = says(card, CALL);
    await card.press("See the first 100");
    const to = wentTo();
    await leave();

    const page = await openCallAgain();

    expect(title).toBe("130 good customers went quiet");
    expect(to).toBe("/insights/call-again");
    expect(peopleOnPage(page)).toHaveLength(100);
    expect(page.text()).toContain("The first 100 of 130");
  });

  it('Given nobody, then the card and the page say "No good customers went quiet", with no rows', async () => {
    answer({ callAgain: 0 });
    answerList([]);
    const card = await openCustomers();
    const onCard = [says(card, CALL), people(card, CALL)];
    await leave();

    const page = await openCallAgain();

    expect(onCard).toEqual(["No good customers went quiet", []]);
    expect(page.text()).toContain("No good customers went quiet");
    expect(peopleOnPage(page)).toEqual([]);
  });

  it('Given a last job in the same month a year ago, then the row says its year, "last in August 2025"; 11 months ago it doesn\'t', async () => {
    vi.setSystemTime(new Date("2026-08-22T18:00:00.000Z"));
    answerList([
      quiet(1, "Oak Hill Realty", 4, "2025-08-22T18:00:00.000Z"),
      quiet(2, "Nina Alvarez", 2, "2025-09-02T18:00:00.000Z"),
    ]);

    const page = await openCallAgain();

    expect(peopleOnPage(page)).toEqual([
      ["Oak Hill Realty", "4 jobs, last in August 2025"],
      ["Nina Alvarez", "2 jobs, last in September"],
    ]);
  });

  it("Given a last job at 11 PM on August 31 in the business time zone, then the row says August", async () => {
    answerList([quiet(1, "Oak Hill Realty", 4, "2026-09-01T04:00:00.000Z")]);

    const page = await openCallAgain();

    expect(peopleOnPage(page)).toEqual([["Oak Hill Realty", "4 jobs, last in August"]]);
  });

  it('Given a customer saved without a name, then the row says "No name" and Call still works', async () => {
    answerList([quiet(9, null, 2, "2026-08-20T18:00:00.000Z")]);
    const page = await openCallAgain();

    await pressCall(page);

    expect(peopleOnPage(page)).toEqual([["No name", "2 jobs, last in August"]]);
    expect(seen.openUrl.mock.calls).toEqual([["tel:+15125550009"]]);
  });

  it('Given an earlier month, then the card says "To call again today" and has today\'s list', async () => {
    const page = await openCustomers("2026-11");

    expect(says(page, CALL_TODAY)).toBe("6 good customers went quiet");
    expect(people(page, CALL_TODAY)).toEqual(FIRST_THREE);
    expect(cardOf(page, CALL)).toBeUndefined();
    expect(listAsks()).toEqual([{ query: { businessId: A } }]);
  });

  it.each([
    ["customers", "app"],
    ["customers", "screen"],
    ["call-again", "app"],
    ["call-again", "screen"],
  ] as const)(
    "Given the person called, booked a job and comes back to the app, then the list is read again (%s, %s)",
    async (name, what) => {
      const page = await openRoute(name);
      const before = page.text();
      await pressCall(page);
      answer({ callAgain: 5, bestCustomers: null });
      answerList(sixQuiet.slice(1));

      await backToFront(what);

      expect(before).toContain("Oak Hill Realty");
      expect(listAsks().length).toBeGreaterThan(1);
      expect(page.text()).toContain(QUIET_NAME);
      expect(page.text()).not.toContain("Oak Hill Realty");
    },
  );
});

describe("month and way back", () => {
  it("Given Insights on an earlier month, then the page is on that month and says it under its title", async () => {
    const insights = await open(InsightsRoute);
    await insights.press("Month before");
    await insights.press(TO_CALL);
    const month = new URLSearchParams(wentTo().split("?")[1]).get("month") ?? "";

    const page = await openCustomers(month);

    expect(month).toBe("2026-11");
    expect(page.parts("TabPage")[0]?.subtitle).toBe("November");
    expect(says(page, KEPT)).toBe("$2,700");
    expect(numberAsks().at(-1)).toEqual({ query: { businessId: A, month: "2026-11" } });
  });

  it("Given a wrong month in the address, or one still to come, then the running month shows", async () => {
    // As the API: a month after the business's own is refused on the path `month`.
    const tooNew = {
      ...bad("validation_failed", 400),
      error: {
        code: "validation_failed",
        message: "",
        details: [{ path: "month", message: "too new" }],
      },
    };
    api.routes.getReturningCustomers = (input) =>
      monthIn(input) > "2026-12" ? tooNew : good(returningValue(monthIn(input)));
    const shown = [];
    for (const month of ["soon", "2026-13", "2027-01"]) {
      const page = await openCustomers(month);
      shown.push([says(page, KEPT), page.text().includes("We couldn't")]);
      await leave();
    }

    expect(shown).toEqual([
      ["$2,393", false],
      ["$2,393", false],
      ["$2,393", false],
    ]);
    expect(JSON.stringify(numberAsks())).not.toMatch(/soon|2026-13/);
  });

  it.each(["customers", "call-again"] as const)(
    'Given either page, then its way back says "Insights" and opens Insights on the month it was on (%s)',
    async (name) => {
      const insights = await open(InsightsRoute);
      await insights.press("Month before");
      const page = await openRoute(name, name === "customers" ? { month: "2026-11" } : {});

      await page.press("Insights");

      // `dismissTo` goes back to the Insights that is open, which keeps its month.
      expect(seen.router.dismissTo).toHaveBeenCalledTimes(1);
      expect(seen.router.dismissTo.mock.calls[0]?.[0]).toMatch(/^\/insights(\?month=2026-11)?$/);
      expect(insights.parts("DateStepper")[0]?.title).toBe("November");
    },
  );
});

describe("states", () => {
  it('Given the numbers are on their way, then the page says "Loading your numbers…" and shows no number', async () => {
    route("getReturningCustomers", never);
    route("listCallAgain", never);

    const page = await openCustomers();

    expect(page.text()).toContain(TITLE);
    expect(page.text()).toContain(LOADING);
    expect(page.text()).not.toMatch(/\d/);
  });

  it("Given the numbers fail with nothing read, then the page says so with Try again, which asks again", async () => {
    route("getReturningCustomers", () => bad("internal_error", 500));
    const page = await openCustomers();
    await settle(RETRIED);
    const failed = page.text();
    const asked = numberAsks().length;
    answer({});

    await page.press("Try again");

    expect(failed).toContain("We couldn't load your numbers.");
    expect(failed).not.toContain("$");
    expect(numberAsks().length).toBeGreaterThan(asked);
    expect(says(page, KEPT)).toBe("$2,393");
  });

  it('Given only the list fails, then its card says "Customers to call again couldn\'t load" with Try again, and the rest stays', async () => {
    route("listCallAgain", () => bad("internal_error", 500));
    const page = await openCustomers();
    await settle(RETRIED);
    const failed = page.text();
    const best = says(page, BEST);
    answerList();

    await page.press("Try again");

    expect(failed).toContain("Customers to call again couldn't load");
    expect(failed).toContain("$2,393");
    expect(best).toBe("Hill Country Rentals used you 9 times");
    expect(people(page, CALL)).toEqual(FIRST_THREE);
  });

  it.each(
    STALE.flatMap(([code, status, note]) =>
      (
        [
          ["customers", "getReturningCustomers"],
          ["customers", "listCallAgain"],
          ["call-again", "listCallAgain"],
        ] as const
      ).map(([name, id]) => ({ name, id, code, status, note })),
    ),
  )(
    "Given an answer and then a failed read of either, or no network, then the rows stay with a line that they are from before ($name, $id, $code)",
    async ({ name, id, code, status, note }) => {
      const page = await openRoute(name);
      const fresh = page.text();

      route(id, () => bad(code, status));
      await backToFront("screen");
      await settle(RETRIED);

      expect(fresh).not.toContain("from before");
      expect(page.text()).toContain(note);
      expect(page.text()).toContain(QUIET_NAME);
      expect(page.has("TabPage")).toBe(true);
      expect(page.text().includes("$2,393")).toBe(name === "customers");
    },
  );

  it("Given a month with no done job, then the page shows $0, its cards say so in words, and the call again list is still there", async () => {
    answer(noJobDone());

    const page = await openCustomers();

    expect(says(page, KEPT)).toBe("$0");
    expect([SHARE, TYPES, TECHS, BEST].map((topic) => says(page, topic))).toEqual(
      Array.from({ length: 4 }, () => "No jobs done to compare"),
    );
    expect(says(page, CALL)).toBe("6 good customers went quiet");
    expect(people(page, CALL)).toEqual(FIRST_THREE);
  });

  it("Given fewer than 10 jobs ever, then Insights with its first jobs shows in the page's place", async () => {
    answer({ hasCharts: false });
    route("getOwnerInsights", () => good(decemberValue({ firstJobs: threeJobs })));

    const page = await openCustomers();

    expect(page.text()).toContain("3 jobs, $575 charged");
    expect(cardOf(page, KEPT)).toBeUndefined();
    expect(page.text()).not.toContain(TITLE);
  });
});

describe("permissions", () => {
  it("Given a person without `customer.view`, then the list is not asked, the row on Insights has no count of customers to call, and the page has no To call again or Your best customers, but all other cards", async () => {
    // With it the list is asked for, so "not asked" below means something.
    await openCustomers();
    const allowed = listAsks().length;
    await leave();
    seen.businesses = { [A]: NO_CUSTOMERS };
    answer({ bestCustomers: null });
    const row = backRow(await open(InsightsRoute));
    await leave();

    const page = await openCustomers();

    expect(allowed).toBe(1);
    expect(listAsks()).toHaveLength(allowed);
    expect(row).toEqual({ title: TITLE, line: FROM_PAST });
    expect([cardOf(page, CALL), cardOf(page, BEST)]).toEqual([undefined, undefined]);
    for (const topic of [KEPT, SHARE, TYPES, TECHS]) {
      expect(cardOf(page, topic), topic).toBeDefined();
    }
    expect(page.text()).not.toMatch(/call again|went quiet/i);
  });

  it('Given a person without `customer.view` who opens Call again by its address, then the page says "You can\'t see Insights here" and nothing is asked', async () => {
    await openCallAgain();
    const allowed = listAsks().length;
    await leave();
    seen.businesses = { [A]: NO_CUSTOMERS };

    const page = await openCallAgain();

    expect(allowed).toBe(1);
    expect(page.text()).toContain(REFUSED);
    expect(listAsks()).toHaveLength(allowed);
    expect(numberAsks()).toEqual([]);
  });

  it.each(["customers", "call-again"] as const)(
    'Given `analytics.view_all` in no business, then both pages say "You can\'t see Insights here" and nothing is asked (%s)',
    async (name) => {
      seen.businesses = { [A]: ["job.view_all", "customer.view"], [B]: ["customer.view"] };

      const page = await openRoute(name);

      expect(page.text()).toContain(REFUSED);
      for (const id of Object.keys(api.routes)) expect(api.asked(id), id).toEqual([]);
    },
  );

  it("Given `customer.view` in one business and `analytics.view_all` in another, then the list is not asked for either", async () => {
    seen.businesses = { [A]: ["job.view_all", "customer.view"], [B]: ["analytics.view_all"] };
    answer({ bestCustomers: null });

    const kept = says(await openCustomers(), KEPT);
    await leave();
    const callAgain = await openCallAgain();

    expect(kept).toBe("$2,393");
    expect(numberAsks()).toEqual([{ query: { businessId: B } }]);
    expect(callAgain.text()).toContain(REFUSED);
    expect(listAsks()).toEqual([]);
  });

  it.each(REFUSALS)(
    "Given the numbers answer 403 or 404, then every number and name leaves the page, and the list's names and phones don't come back when the next read fails (%s)",
    async (code, status) => {
      const page = await openCustomers();
      const before = page.text();

      route("getReturningCustomers", () => bad(code, status));
      route("listCallAgain", () => bad("internal_error", 500));
      await backToFront("screen");
      await settle(RETRIED);
      const refused = page.text();
      const held = inMemory();
      answer({ bestCustomers: null });
      await backToFront("screen");
      await settle(RETRIED);

      expect(before).toContain(QUIET_NAME);
      expect(refused).toContain(REFUSED);
      expect(refused).not.toMatch(PERSONAL);
      expect(refused).not.toMatch(/\d/);
      expect(held).not.toMatch(PERSONAL);
      // The numbers may be seen again, the list still can't be read.
      expect(says(page, KEPT)).toBe("$2,393");
      expect(page.text()).not.toMatch(PERSONAL);
      expect(callButtons(page)).toEqual([]);
    },
  );

  it.each(REFUSALS)(
    "Given the list answers 403 or 404, then its card and Your best customers leave, also when the numbers then fail, and the other cards stay (%s)",
    async (code, status) => {
      const page = await openCustomers();
      const before = page.text();
      const cards = () => ({
        text: page.text(),
        names: [CALL, BEST].filter((topic) => cardOf(page, topic)),
        others: [KEPT, SHARE, TYPES, TECHS].filter((topic) => cardOf(page, topic)),
      });

      route("listCallAgain", () => bad(code, status));
      await backToFront("screen");
      const refused = cards();
      route("getReturningCustomers", () => bad("internal_error", 500));
      await backToFront("screen");
      await settle(RETRIED);
      const failed = cards();

      expect(before).toContain(QUIET_NAME);
      expect(before).toContain(BEST_NAME);
      for (const { text, names, others } of [refused, failed]) {
        expect(text).not.toMatch(PERSONAL);
        expect(names).toEqual([]);
        expect(others).toEqual([KEPT, SHARE, TYPES, TECHS]);
      }
    },
  );

  it.each(REFUSALS)(
    "Given Call again open and its list refused, then the page has no name or phone, and none after a later failed read (%s)",
    async (code, status) => {
      const page = await openCallAgain();
      const before = page.text();

      route("listCallAgain", () => bad(code, status));
      await backToFront("screen");
      const refused = { text: page.text(), calls: callButtons(page), held: inMemory() };
      route("listCallAgain", () => bad("service_unavailable"));
      await backToFront("screen");
      await settle(RETRIED);

      expect(before).toContain(QUIET_NAME);
      expect(refused.text).toContain(REFUSED);
      expect(refused.text).not.toMatch(PERSONAL);
      expect(refused.calls).toEqual([]);
      expect(refused.held).not.toMatch(PERSONAL);
      expect(page.text()).not.toMatch(PERSONAL);
      expect(callButtons(page)).toEqual([]);
    },
  );

  it.each(REFUSALS)(
    "Given the page opened with what Insights held, then a refusal takes the names from both, also for a page opened later whose read fails (%s)",
    async (code, status) => {
      await open(InsightsRoute);
      route("getReturningCustomers", never);
      const page = await openCustomers("2026-12");
      const before = page.text();

      route("getReturningCustomers", () => bad(code, status));
      await backToFront("screen");
      const kept = inMemory();
      route("getReturningCustomers", () => bad("internal_error", 500));
      const later = await openCustomers("2026-12");
      await settle(RETRIED);

      expect(before).toContain("$2,393");
      expect(before).toContain(BEST_NAME);
      expect(kept).not.toMatch(PERSONAL);
      for (const one of [page, later]) {
        expect(one.text()).not.toMatch(PERSONAL);
        expect(one.text()).not.toContain("$2,393");
      }
    },
  );

  it.each(
    (["customers", "call-again"] as const).flatMap((name) =>
      REFUSALS.map(([code, status]) => ({ name, code, status })),
    ),
  )(
    "Given the list refused on either page over Insights, then no held month keeps the best customers, also for a page opened later with no network ($name, $code)",
    async ({ name, code, status }) => {
      await open(InsightsRoute);
      // Another month than Insights', so both are held.
      const page = await openRoute(name, name === "customers" ? { month: "2026-11" } : {});
      const before = inMemory();

      route("getReturningCustomers", () => bad("service_unavailable"));
      route("listCallAgain", () => bad(code, status));
      await backToFront("screen");
      await settle(RETRIED);
      const kept = inMemory();
      await page.close();
      route("listCallAgain", () => bad("service_unavailable"));
      const later = await openCustomers();
      await settle(RETRIED);

      expect(before).toContain(BEST_NAME);
      expect(kept).not.toMatch(PERSONAL);
      expect(says(later, KEPT)).toBe("$2,393");
      expect(cardOf(later, BEST)).toBeUndefined();
      expect(later.text()).not.toMatch(PERSONAL);
    },
  );

  it("Given the list refused while the numbers are on their way, then that answer brings no name, and the numbers are asked again", async () => {
    const late = held();
    route("getReturningCustomers", late.route);
    const lateList = held();
    route("listCallAgain", lateList.route);
    const page = await openCustomers("2026-11");
    // The API gives no names to who may not see customers.
    answer({ bestCustomers: null });

    lateList.answer(bad("permission_denied", 403));
    await settle();
    late.answer(good(returningValue("2026-11")));
    await settle();

    expect(inMemory()).not.toMatch(PERSONAL);
    expect(cardOf(page, KEPT)).toBeDefined();
    expect(page.text()).not.toContain("Loading");
  });

  it("Given one month's numbers refused while another month's are on their way, then that answer brings no name or number back", async () => {
    const insights = await open(InsightsRoute);
    const page = await openCustomers("2026-11");
    const before = inMemory();
    const late = held();
    api.routes.getReturningCustomers = ({ query }) =>
      query?.month ? bad("permission_denied", 403) : late.route();

    await backToFront("screen");
    late.answer(good(returningValue()));
    await settle();

    expect(before).toContain(BEST_NAME);
    expect(page.text()).toContain(REFUSED);
    expect(inMemory()).not.toMatch(PERSONAL);
    expect(insights.text()).not.toContain(FROM_PAST);
  });

  it("Given the list refused and then failing, then fresh numbers have no line that they are from before", async () => {
    const page = await openCustomers();
    route("listCallAgain", () => bad("permission_denied", 403));
    await backToFront("screen");

    route("listCallAgain", () => bad("internal_error", 500));
    await backToFront("screen");
    await settle(RETRIED);

    expect(says(page, KEPT)).toBe("$2,393");
    expect(page.text()).not.toContain("from before");
  });

  it("Given the list has no answer yet, then Your best customers waits for it", async () => {
    const late = held();
    route("listCallAgain", late.route);
    const page = await openCustomers();
    const waiting = { text: page.text(), best: cardOf(page, BEST) };

    late.answer(bad("permission_denied", 403));
    await settle();

    expect(waiting.text).toContain("$2,393");
    expect(waiting.text).toContain(LOADING);
    expect(waiting.best).toBeUndefined();
    expect(page.text()).not.toMatch(PERSONAL);
  });

  it.each(["getOwnerInsights", "getMoneyToActOn"] as const)(
    "Given the month on Insights or the money read is refused, then the card is gone with this row (%s)",
    async (id) => {
      const page = await open(InsightsRoute);
      const before = backRow(page);

      route(id, () => bad("permission_denied", 403));
      await backToFront("screen");

      expect(before).toEqual({ title: TO_CALL, line: FROM_PAST });
      expect(actOnCard(page)).toBeNull();
      expect(page.text()).not.toMatch(/call again|past customers/i);
    },
  );

  const others = [
    ["person", () => signInAs(OTHER_PERSON)],
    [
      "business",
      () => {
        seen.businesses = { [B]: OWNER };
      },
    ],
  ] as const;
  it.each(
    others.flatMap(([who, change]) =>
      (["insights", "customers", "call-again"] as const).map((at) => ({ who, change, at })),
    ),
  )(
    "Given another person or business, then the first one's names, phones and money never show under it ($who, $at)",
    async ({ who, change, at }) => {
      const page = at === "insights" ? await open(InsightsRoute) : await openRoute(at);
      const before = page.text();
      for (const id of ["getOwnerInsights", "getReturningCustomers", "listCallAgain"]) {
        route(id, never);
      }
      // Insights shows its card only under a month, so there the month answers.
      if (at === "insights") route("getOwnerInsights", () => good(decemberValue()));

      change();
      await settle();

      const asks = at === "call-again" ? listAsks() : numberAsks();
      expect(before).toMatch(at === "insights" ? /6 customers to call again/ : PERSONAL);
      expect(asks).toHaveLength(2);
      expect(asks[1]?.query?.businessId).toBe(who === "business" ? B : A);
      expect(page.text()).toContain(LOADING);
      expect(page.text()).not.toMatch(PERSONAL);
      expect(page.text()).not.toMatch(/\$2,393|20 of 87|\d customers? to call/);
      expect(callButtons(page)).toEqual([]);
    },
  );
});
