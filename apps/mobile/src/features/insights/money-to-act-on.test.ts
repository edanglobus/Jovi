// Spec: agent-os/specs/2026-12-25-1946-phone-insights-cards (B593): the card with unpaid money and estimates. The real
// routes, screens and hooks run on a fake API, so nothing is assumed of money-to-act-on.ts but what the page shows.
// Its third row, Customers who come back (B465), is in customers-back.test.ts; here it only stands under the two.
import { getMoneyToActOn, type MoneyToActOn, type OwnerInsights } from "@jovi/shared";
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
import { returningValue } from "./fake-customers";
import { DANI, daniValue, decemberValue, finishedValue, numbersOf, threeJobs } from "./fake-owner";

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
const OWNER = ["analytics.view_all", "job.create", "team.manage"];
/** Longer than the wait before the one retry of a failed read. */
const RETRIED = 5_000;
const KEPT = "$10,474";
const UNPAID = "$1,240 unpaid";
const WAITING = "2 estimates waiting";
const ROWS = [
  { title: UNPAID, line: "$420 for over a month" },
  { title: WAITING, line: "$860, 6 of your last 10 became jobs" },
];
/** OWNER may not see customers, so the row has no count of them. Its line is the month's. */
const BACK = {
  title: "Customers who come back",
  line: "20 of 87 jobs came from past customers",
};
const ALL_ROWS = [...ROWS, BACK];
const EARLIER_ROWS = [...ROWS, { ...BACK, line: undefined }];
const loadingAll = () => {
  answerMoney(never);
  api.routes.getReturningCustomers = never;
};

/** Invoices up to 7, 8 to 30 and over 30 days old, in cents. */
function unpaidOf(week: number, month: number, older: number): MoneyToActOn["unpaid"] {
  const totalCents = week + month + older;
  const age = (name: "week" | "month" | "older", cents: number) => ({
    age: name,
    invoices: cents > 0 ? 1 : 0,
    totalCents: cents,
  });
  const ages = [age("week", week), age("month", month), age("older", older)];
  return {
    title:
      totalCents > 0
        ? { kind: "waiting", totalCents, olderCents: older }
        : { kind: "nothing_unpaid" },
    invoices: ages.reduce((sum, { invoices }) => sum + invoices, 0),
    totalCents,
    ages,
  };
}

/** How many estimates became jobs, wait and were declined, at $430 each. */
function estimatesOf(
  becameJobs: number,
  waiting: number,
  declined: number,
): MoneyToActOn["estimates"] {
  const counted = becameJobs + waiting + declined;
  const result = (name: "became_job" | "waiting" | "declined", estimates: number) => ({
    result: name,
    estimates,
    totalCents: estimates * 43_000,
  });
  return {
    title: counted > 0 ? { kind: "became_jobs", becameJobs, counted } : { kind: "no_estimates" },
    results: [
      result("became_job", becameJobs),
      result("waiting", waiting),
      result("declined", declined),
    ],
  };
}

/** The picture's numbers with some parts changed. Throws when the API could not send it. */
const moneyOf = (parts: Partial<MoneyToActOn> = {}): MoneyToActOn =>
  getMoneyToActOn.response.schema.parse({
    timeZone: "America/Chicago",
    unpaid: unpaidOf(50_000, 32_000, 42_000),
    estimates: estimatesOf(6, 2, 2),
    ...parts,
  });

let api: ReturnType<typeof fakeRoutes>;
const asks = () => api.asked("getMoneyToActOn");
const monthAsks = () => api.asked("getOwnerInsights");
const answerMoney = (answer: () => unknown) => {
  api.routes.getMoneyToActOn = answer;
};
/** What the phone still holds of the card's read. */
const moneyInMemory = () =>
  (seen.client as QueryClient)
    .getQueryCache()
    .getAll()
    .filter(({ queryKey }) => queryKey.includes("toActOn"))
    .map(({ state }) => state.data ?? null);
const answerMonth = (value: OwnerInsights) => {
  api.routes.getOwnerInsights = () => good(value);
};

type Node = ReturnType<Page["all"]>[number];
const wordsIn = (node: Node | string): string[] =>
  typeof node === "string" ? [node] : node.kids.flatMap(wordsIn);
const rowsIn = (node: Node): Node[] =>
  node.kids.flatMap((kid) =>
    typeof kid === "string" ? [] : kid.type === "ListRow" ? [kid] : rowsIn(kid),
  );
/** The card's place and what it says; the page's other group has the four parts. */
function cardOf(page: Page) {
  const at = page
    .all()
    .findIndex((node) => node.type === "GroupCard" && !wordsIn(node).includes("What got away"));
  const node = page.all()[at];
  if (!node) return null;
  return {
    at,
    band: node.props.title,
    note: node.props.note,
    rows: rowsIn(node).map(({ props }) => ({ title: props.title, line: props.line })),
    text: wordsIn(node).join(" | "),
  };
}

/** Opens Insights with this answer and gives the card's rows. */
async function rowsFor(parts: Partial<MoneyToActOn>) {
  answerMoney(() => good(moneyOf(parts)));
  const page = await open(InsightsRoute);
  const rows = cardOf(page)?.rows;
  await leave();
  return rows;
}
const unpaidRow = async (unpaid: MoneyToActOn["unpaid"]) => (await rowsFor({ unpaid }))?.[0];
const estimatesRow = async (estimates: MoneyToActOn["estimates"]) =>
  (await rowsFor({ estimates }))?.[1];

beforeEach(async () => {
  await start("2026-12-22T18:00:00.000Z");
  seen.businesses = { [A]: OWNER };
  api = fakeRoutes({
    getOwnerInsights: ({ query }) =>
      good(
        query?.techId ? daniValue() : query?.month ? finishedValue(query.month) : decemberValue(),
      ),
    getMoneyToActOn: () => good(moneyOf()),
    getReturningCustomers: ({ query }) =>
      good(returningValue(query?.month ?? "2026-12", { bestCustomers: null })),
    listMembers: () => good({ members: [] }),
  });
});
afterEach(async () => {
  await leave();
  vi.useRealTimers();
});

describe("Unpaid", () => {
  it('Given $1,240 unpaid with $420 over 30 days, then the row says "$1,240 unpaid" and "$420 for over a month"', async () => {
    const row = await unpaidRow(unpaidOf(50_000, 32_000, 42_000));

    expect(row).toEqual({ title: "$1,240 unpaid", line: "$420 for over a month" });
  });

  it('Given money unpaid but none over 30 days, then the row says only "$820 unpaid"', async () => {
    const row = await unpaidRow(unpaidOf(50_000, 32_000, 0));

    expect(row).toEqual({ title: "$820 unpaid", line: undefined });
  });

  it('Given nothing unpaid, then the row says "No customer owes you money", with no line', async () => {
    const row = await unpaidRow(unpaidOf(0, 0, 0));

    expect(row).toEqual({ title: "No customer owes you money", line: undefined });
  });
});

describe("Estimates", () => {
  it('Given 2 waiting for $860 and 6 of the last 10 approved, then the row says "2 estimates waiting" and "$860, 6 of your last 10 became jobs"; given 1 waiting, "1 estimate waiting"', async () => {
    const two = await estimatesRow(estimatesOf(6, 2, 2));
    const one = await estimatesRow(estimatesOf(6, 1, 3));

    expect(two).toEqual({
      title: "2 estimates waiting",
      line: "$860, 6 of your last 10 became jobs",
    });
    expect(one).toEqual({
      title: "1 estimate waiting",
      line: "$430, 6 of your last 10 became jobs",
    });
  });

  it('Given none waiting, then the row says only "6 of your last 10 became jobs"', async () => {
    const row = await estimatesRow(estimatesOf(6, 0, 4));

    expect(row).toEqual({ title: "6 of your last 10 became jobs", line: undefined });
  });

  it('Given one sent estimate, then the row says "Your one estimate became a job", "is waiting" with its money, or "was declined"', async () => {
    const becameJob = await estimatesRow(estimatesOf(1, 0, 0));
    const waiting = await estimatesRow(estimatesOf(0, 1, 0));
    const declined = await estimatesRow(estimatesOf(0, 0, 1));

    expect([becameJob, waiting, declined]).toEqual([
      { title: "Your one estimate became a job", line: undefined },
      { title: "Your one estimate is waiting", line: "$430" },
      { title: "Your one estimate was declined", line: undefined },
    ]);
  });

  it('Given no sent estimate, then the row says "No estimates sent yet", with no line', async () => {
    const row = await estimatesRow(estimatesOf(0, 0, 0));

    expect(row).toEqual({ title: "No estimates sent yet", line: undefined });
  });
});

describe("the card", () => {
  it("Given a month, then the card has Unpaid first and Estimates second, and stands between the four numbers and Where the money went", async () => {
    const page = await open(InsightsRoute);

    const card = cardOf(page);
    const numbers = page.all().findIndex(({ type }) => type === "StatStrip");
    const went = page
      .all()
      .findIndex(
        ({ type, props }) => type === "ChartCard" && props.topic === "Where the money went",
      );

    expect(card?.rows).toEqual(ALL_ROWS);
    expect(numbers).toBeGreaterThan(-1);
    expect(card?.at).toBeGreaterThan(numbers);
    expect(card?.at).toBeLessThan(went);
  });

  it("Given the numbers don't add up, then each still shows as sent", async () => {
    const odd = moneyOf({
      unpaid: {
        ...unpaidOf(100, 200, 300),
        title: { kind: "waiting", totalCents: 124_000, olderCents: 200_000 },
        totalCents: 124_000,
      },
      estimates: {
        title: { kind: "became_jobs", becameJobs: 9, counted: 10 },
        results: [
          { result: "became_job", estimates: 1, totalCents: 100 },
          { result: "waiting", estimates: 7, totalCents: 12_300 },
          { result: "declined", estimates: 8, totalCents: 0 },
        ],
      },
    });

    const rows = await rowsFor(odd);

    expect(rows).toEqual([
      { title: "$1,240 unpaid", line: "$2,000 for over a month" },
      { title: "7 estimates waiting", line: "$123, 9 of your last 10 became jobs" },
      BACK,
    ]);
  });

  it("Given Unpaid or Estimates, then it opens nothing and has no arrow", async () => {
    const page = await open(InsightsRoute);

    const rows = [page.row(UNPAID), page.row(WAITING)];

    expect(rows).toMatchObject(ROWS);
    // ListRow draws its arrow only with `onPress`.
    expect(rows.map((row) => [row?.onPress, row?.end])).toEqual([
      [undefined, undefined],
      [undefined, undefined],
    ]);
  });

  it('Given an earlier month, then the card says "Today" over the same numbers, and the running month doesn\'t', async () => {
    const page = await open(InsightsRoute);
    const running = cardOf(page);

    await page.press("Month before");
    const earlier = cardOf(page);

    expect(page.text()).toContain("November");
    expect(running).toMatchObject({ band: undefined, rows: ALL_ROWS });
    expect(earlier).toMatchObject({ band: "Today", rows: EARLIER_ROWS });
  });

  it("Given another month is picked, then the ask is the same, with no month in it", async () => {
    const page = await open(InsightsRoute);
    const before = asks().length;

    await page.press("Month before");
    await backToFront("screen");

    expect(monthAsks().at(-1)).toEqual({ query: { businessId: A, month: "2026-11" } });
    expect(before).toBe(1);
    expect(asks().length).toBeGreaterThan(before);
    for (const ask of asks()) expect(ask).toEqual({ query: { businessId: A } });
  });

  it("Given a month with no job, then the card still shows", async () => {
    answerMonth(finishedValue("2026-10", numbersOf(0, 0, 0, 0, 0)));

    const page = await open(InsightsRoute);

    expect(page.text()).toContain("No finished jobs in October");
    expect(cardOf(page)?.rows).toEqual(EARLIER_ROWS);
  });

  it("Given fewer than 10 jobs ever, one tech's page or one of the four parts, then the card doesn't show and is not asked for", async () => {
    // Insights itself asks, so "not asked" below means something.
    await open(InsightsRoute);
    const onInsights = asks().length;
    await leave();

    const tech = await open(TechRoute, { techId: DANI });
    const part = await open(PartRoute, { part: "areas" });
    const others = [tech.text(), part.text()];
    await leave();
    answerMonth(decemberValue({ firstJobs: threeJobs }));
    const first = await open(InsightsRoute);

    expect(onInsights).toBe(1);
    expect(asks()).toHaveLength(onInsights);
    expect(others[0]).toContain("Dani");
    expect(others[1]).toContain("Austin");
    expect(first.text()).toContain("3 jobs, $575 charged");
    for (const text of [...others, first.text()]) expect(text).not.toMatch(/unpaid|estimate/i);
  });
});

describe("states", () => {
  it('Given the read is on its way, then the card has one row, "Loading your numbers…", and no number', async () => {
    loadingAll();

    const page = await open(InsightsRoute);
    const card = cardOf(page);

    expect(page.text()).toContain(KEPT);
    expect(card?.rows).toEqual([{ title: "Loading your numbers…", line: undefined }]);
    expect(card?.text).not.toMatch(/\d/);
  });

  it('Given the read fails with nothing read, then the card says "Unpaid money and estimates couldn\'t load" with Try again, and the rest of Insights stays', async () => {
    answerMoney(() => bad("internal_error", 500));

    const page = await open(InsightsRoute);
    await settle(RETRIED);
    const failed = cardOf(page);
    const rest = page.text();
    answerMoney(() => good(moneyOf()));
    await page.press("Try again");

    expect(failed?.rows).toMatchObject([
      { title: "Unpaid money and estimates couldn't load" },
      BACK,
    ]);
    expect(failed?.text).toContain("Try again");
    for (const words of [KEPT, "What got away"]) expect(rest).toContain(words);
    expect(cardOf(page)?.rows).toEqual(ALL_ROWS);
  });

  it.each([
    ["internal_error", 500, "We couldn't get new numbers. These are from before."],
    ["service_unavailable", undefined, "You're offline. These numbers are from before."],
  ] as const)(
    "Given an answer and then a failed read, then the rows stay, with a line that they are from before (%s)",
    async (code, status, line) => {
      const page = await open(InsightsRoute);
      const fresh = cardOf(page);

      answerMoney(() => bad(code, status));
      await backToFront("screen");
      await settle(RETRIED);

      expect(fresh).toMatchObject({ rows: ALL_ROWS, note: undefined });
      expect(cardOf(page)).toMatchObject({ rows: ALL_ROWS, note: line });
    },
  );

  it("Given Insights shows again, comes to the front or Try again is pressed, then the card is read again with the month", async () => {
    const counts = () => ({ card: asks().length, month: monthAsks().length });
    const page = await open(InsightsRoute);
    const opened = counts();

    await backToFront("screen");
    const shownAgain = counts();
    await backToFront("app");
    const inFront = counts();
    await leave();
    answerMoney(() => bad("internal_error", 500));
    const failed = await open(InsightsRoute);
    await settle(RETRIED);
    const beforePress = counts();
    await failed.press("Try again");
    const pressed = counts();

    expect(page).not.toBe(failed);
    expect(opened).toEqual({ card: 1, month: 1 });
    expect(shownAgain).toEqual({ card: 2, month: 2 });
    expect(inFront).toEqual({ card: 3, month: 3 });
    expect(pressed.card).toBeGreaterThan(beforePress.card);
    expect(pressed.month).toBeGreaterThan(beforePress.month);
  });
});

describe("permissions", () => {
  it("Given `analytics.view_all` in no business, then nothing is asked and there is no card", async () => {
    // With it the card is asked for, so "not asked" below means something.
    await open(InsightsRoute);
    const allowed = asks().length;
    await leave();
    seen.businesses = { [A]: ["job.create", "team.manage"], [B]: ["job.view_all"] };

    const page = await open(InsightsRoute);

    expect(allowed).toBe(1);
    expect(asks()).toHaveLength(allowed);
    expect(page.text()).toContain("You can't see Insights here");
    expect(cardOf(page)).toBeNull();
  });

  it("Given `analytics.view_all` only in the second business, then the ask is about that one", async () => {
    seen.businesses = { [A]: ["job.create", "job.view_all"], [B]: OWNER };

    const page = await open(InsightsRoute);

    expect(asks()).toEqual([{ query: { businessId: B } }]);
    expect(cardOf(page)?.rows).toEqual(ALL_ROWS);
  });

  it.each([
    ["permission_denied", 403],
    ["no_business", 403],
    ["not_found", 404],
  ] as const)(
    "Given a 403 or 404, then the card is gone with its numbers, and none comes back when the next read fails (%s)",
    async (code, status) => {
      const page = await open(InsightsRoute);
      const before = cardOf(page);

      answerMoney(() => bad(code, status));
      await backToFront("screen");
      const refused = { card: cardOf(page), text: page.text() };
      answerMoney(() => bad("service_unavailable"));
      await backToFront("screen");
      await settle(RETRIED);
      const failed = { card: cardOf(page), text: page.text() };

      expect(before?.rows).toEqual(ALL_ROWS);
      for (const { card, text } of [refused, failed]) {
        expect(card).toBeNull();
        expect(text).toContain(KEPT);
        expect(text).not.toMatch(/unpaid|estimate|\$1,240|\$860/i);
      }
    },
  );

  it.each([
    ["permission_denied", 403],
    ["not_found", 404],
  ] as const)(
    "Given the month is refused, then the card's numbers leave memory, and a month that is back starts the card again (%s)",
    async (code, status) => {
      const page = await open(InsightsRoute);
      const before = cardOf(page);
      const late = held();

      // The card's read is on its way when the month is refused, and answers after.
      answerMoney(late.route);
      api.routes.getOwnerInsights = () => bad(code, status);
      await backToFront("screen");
      const asked = asks().length;
      late.answer(good(moneyOf()));
      await settle();
      const refused = { card: cardOf(page), text: page.text(), asked: asks().length };
      const kept = JSON.stringify(moneyInMemory());
      loadingAll();
      answerMonth(decemberValue());
      await backToFront("screen");

      expect(before?.rows).toEqual(ALL_ROWS);
      expect(refused).toMatchObject({ card: null, asked });
      expect(refused.text).toContain("You can't see Insights here");
      expect(kept).not.toContain("totalCents");
      expect(page.text()).toContain(KEPT);
      expect(cardOf(page)?.rows).toEqual([{ title: "Loading your numbers…", line: undefined }]);
    },
  );

  it.each([
    ["person", () => signInAs(OTHER_PERSON), A],
    [
      "business",
      () => {
        seen.businesses = { [B]: OWNER };
      },
      B,
    ],
  ] as const)(
    "Given another person or business, then the first one's money never shows under it (%s)",
    async (_, change, businessId) => {
      const page = await open(InsightsRoute);
      const first = cardOf(page);

      loadingAll();
      change();
      await settle();

      expect(first?.rows).toEqual(ALL_ROWS);
      expect(asks()).toHaveLength(2);
      expect(asks()[1]).toEqual({ query: { businessId } });
      expect(cardOf(page)?.rows).toEqual([{ title: "Loading your numbers…", line: undefined }]);
      expect(page.text()).not.toMatch(/\$1,240|\$860/);
    },
  );
});
