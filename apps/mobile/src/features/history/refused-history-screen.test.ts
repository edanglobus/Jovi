// Spec: agent-os/specs/2026-12-26-1510-phone-money-refused (B731): a month and the months list drop what the
// API refuses. The real routes, screens and hooks run on a fake API.
// Also agent-os/specs/2026-12-26-1915-phone-refusal-leftovers (B743): the totals, and a list left early.
// Now is 2:10 PM, Tuesday Dec 22 2026, Chicago.
import { getMonthInsights, type JobSearchRow, listHistoryMonths, searchJobs } from "@jovi/shared";
import type { QueryClient } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  bad,
  fakeRoutes,
  good,
  held,
  leave,
  open,
  type Page,
  seen,
  settle,
  signInAs,
  start,
} from "../../../test/screen.fake";
import HistoryRoute from "../../app/history";
import MonthRoute from "../../app/history/[month]";

vi.mock("react", async () => (await import("../../../test/screen.fake")).react());
vi.mock("react-native", async () => (await import("../../../test/screen.fake")).reactNative());
vi.mock("react-native-safe-area-context", async () =>
  (await import("../../../test/screen.fake")).safeArea(),
);
vi.mock("@tanstack/react-query", async () =>
  (await import("../../../test/screen.fake")).reactQuery(),
);
vi.mock("@jovi/ui", async () => (await import("../../../test/screen.fake")).ui());
vi.mock("expo-router", async () => (await import("../../../test/screen.fake")).expoRouter());
vi.mock("expo-linking", async () => (await import("../../../test/screen.fake")).expoLinking());
vi.mock("expo-crypto", async () => (await import("../../../test/screen.fake")).expoCrypto());
vi.mock("../auth", async () => (await import("../../../test/screen.fake")).auth());
vi.mock("../shell", async () => ({
  ...(await (await import("../../../test/screen.fake")).shell()),
  shareDeviceNow: () => ({}),
}));

const NOW = "2026-12-22T20:10:00.000Z";
const A = "0193b6a0-7c00-7000-8000-00000000000a";
const B = "0193b6a0-7c00-7000-8000-00000000000b";
const ZONE = "America/Chicago";
const GONE = "You no longer have access to this business.";

/** Every way the API says the person may no longer see it. */
const REFUSALS = [
  ["not_found", 404],
  ["permission_denied", 403],
  ["no_business", 403],
] as const;
const offline = () => bad("service_unavailable");
const failed = () => bad("internal_error", 500);
const NO_ANSWERS = [
  { way: "has no network", isOffline: true, answer: offline },
  { way: "gets a 500", isOffline: false, answer: failed },
];

const job = (n: number, parts: Partial<JobSearchRow> = {}): JobSearchRow => ({
  id: `0193b6a0-7c00-7000-8000-00000000010${n}`,
  businessId: A,
  number: 1000 + n,
  status: "done",
  urgent: false,
  jobType: { name: "Car lockout", icon: "car" },
  customerId: "0193b6a0-7c00-7000-8000-0000000000d1",
  customerName: "Maria Lopez",
  address: "2100 Ross Ave",
  techId: "0193b6a0-7c00-7000-8000-0000000000a1",
  techName: "Mike",
  start: "2026-11-14T18:00:00.000Z",
  closedAt: "2026-11-14T19:00:00.000Z",
  amountCents: 18_000,
  paymentMethod: "cash",
  unpaidInvoice: null,
  quotedPriceCents: null,
  notes: null,
  ...parts,
});
/** Throws when the API could not send it, as each answer below. */
const jobsPage = (items: JobSearchRow[], nextCursor: string | null = null) =>
  good(
    searchJobs.response.schema.parse({
      items,
      nextCursor,
      totals: [{ businessId: A, jobs: 142, amountCents: 1_842_000, unpaidCents: 0 }],
    }),
  );
const numbers = {
  revenueCents: 1_842_000,
  jobsDone: 142,
  jobsCanceled: 0,
  averageCents: 12_972,
  cancelRateBasisPoints: 0,
  businessProfitCents: 987_000,
  earningsCents: null,
};
const monthNamed = (name: string) =>
  good(
    getMonthInsights.response.schema.parse({
      timeZone: ZONE,
      month: name,
      scope: "business",
      current: numbers,
      previous: numbers,
      myMonth: null,
    }),
  );
const month = () => monthNamed("2026-11");
const months = () =>
  good(
    listHistoryMonths.response.schema.parse({
      timeZone: ZONE,
      scope: "business",
      years: [{ year: 2026, revenueCents: 9_492_000, jobsDone: 747 }],
      months: [
        {
          month: "2026-11",
          revenueCents: 1_842_000,
          jobsDone: 142,
          averageCents: 12_972,
          businessProfitCents: 987_000,
          earningsCents: null,
          settlement: "open",
        },
      ],
      settleUp: { weekday: 5, nextOn: "2026-12-25" },
    }),
  );

let api: ReturnType<typeof fakeRoutes>;

beforeEach(async () => {
  await start(NOW);
  signInAs(seen.userId);
  seen.businesses = { [A]: ["job.view_all"] };
  api = fakeRoutes({
    getMonthInsights: month,
    searchJobs: () => jobsPage([job(1)]),
    listHistoryMonths: months,
  });
});
afterEach(async () => {
  await leave();
  signInAs(null);
  (seen.client as QueryClient).clear();
  vi.useRealTimers();
});

const openMonth = () => open(MonthRoute, { month: "2026-11" });
const openMonths = () => open(HistoryRoute);
// The tiles, then the row of the job.
const MONTH = ["Revenue", "$18,420", "Profit", "$9,870", "Maria Lopez", "Mike", "$180"];
const MONTHS = ["$94,920", "November", "$18,420", "$9,870"];

async function readAgain() {
  void (seen.client as QueryClient).invalidateQueries();
  await settle();
}
/** This read gives this answer from now on, and the screen reads again. */
async function answerWith(id: string, answer: (typeof api.routes)[string]) {
  api.routes[id] = answer;
  await readAgain();
}

/** Past the 30 seconds a list is not asked again. */
const LONG_AGO_MS = 31_000;

/** Only the month's numbers are read again. */
async function readNumbers() {
  void (seen.client as QueryClient).invalidateQueries({ queryKey: ["historyMonth"] });
  await settle();
}
/** An answer is not asked again for 30 seconds, as in the app. */
const keepFresh = () =>
  (seen.client as QueryClient).setDefaultOptions({
    queries: { retry: false, staleTime: 30_000 },
  });

/** Every read fails the same way from now on, and the screen reads again. */
async function loseAll({ isOffline, answer }: { isOffline: boolean; answer: () => unknown }) {
  seen.offline = isOffline;
  for (const id of Object.keys(api.routes)) api.routes[id] = answer;
  await readAgain();
}
const noNetwork = () => loseAll({ isOffline: true, answer: offline });

/** Which of these texts are on the page: all of them before, none after a refusal. */
const shown = (page: Page, texts: readonly string[]) =>
  texts.filter((text) => page.text().includes(text));

describe("a month's jobs", () => {
  it.each(REFUSALS)(
    "Given a month's jobs, when the list is refused (%s), then customers, techs, amounts and tiles are gone, also after a next read with no network",
    async (code, status) => {
      const page = await openMonth();
      const before = shown(page, MONTH);

      await answerWith("searchJobs", () => bad(code, status));
      const refused = page.text();
      const afterRefusal = shown(page, MONTH);
      await noNetwork();

      expect(before).toEqual(MONTH);
      expect(afterRefusal).toEqual([]);
      expect(refused).toContain(GONE);
      expect(shown(page, MONTH)).toEqual([]);
    },
  );

  it.each(REFUSALS)(
    "Given a month's jobs, when the next page is refused (%s), then customers, techs, amounts and tiles are gone, also after a next read with no network",
    async (code, status) => {
      api.routes.searchJobs = ({ body }) =>
        body?.cursor === undefined ? jobsPage([job(1)], "second") : bad(code, status);
      const page = await openMonth();
      const before = shown(page, MONTH);

      page.scrollToEnd();
      await settle();
      const lastCursor = api.asked("searchJobs").at(-1)?.body?.cursor;
      const refused = page.text();
      const afterRefusal = shown(page, MONTH);
      await noNetwork();

      expect(before).toEqual(MONTH);
      expect(lastCursor).toBe("second");
      expect(afterRefusal).toEqual([]);
      expect(refused).toContain(GONE);
      expect(shown(page, MONTH)).toEqual([]);
    },
  );

  // B731, review: the numbers and the list don't always answer in the same round.
  it.each(REFUSALS)(
    "Given a month's jobs, when only its numbers are refused (%s), then no job comes back after a read with no network, nor when the month is opened again",
    async (code, status) => {
      keepFresh();
      const page = await openMonth();
      const before = shown(page, MONTH);
      const jobsAsked = api.asked("searchJobs").length;

      api.routes.getMonthInsights = () => bad(code, status);
      await readNumbers();
      const refused = page.text();
      const asked = api.asked("searchJobs").length;
      seen.offline = true;
      for (const id of Object.keys(api.routes)) api.routes[id] = offline;
      await readNumbers();
      const later = shown(page, MONTH);
      await leave();
      const again = await openMonth();

      expect(before).toEqual(MONTH);
      expect(refused).toContain(GONE);
      expect(asked).toBe(jobsAsked);
      expect(later).toEqual([]);
      expect(shown(again, MONTH)).toEqual([]);
    },
  );

  // B731, second review: each filter has its own copy of the names.
  it.each([
    { way: "with no network", isOffline: true },
    { way: "right away, still refused", isOffline: false },
  ])(
    "Given a month's jobs, when the jobs under the Closed chip are refused, then no job shows when the month is opened again $way",
    async ({ isOffline }) => {
      keepFresh();
      const page = await openMonth();
      const before = shown(page, MONTH);
      api.routes.searchJobs = () => bad("permission_denied", 403);
      await page.press("Closed");
      await settle();
      const refused = page.text();
      const afterRefusal = shown(page, MONTH);
      await leave();

      seen.offline = isOffline;
      if (isOffline) for (const id of Object.keys(api.routes)) api.routes[id] = offline;
      const again = await openMonth();

      expect(before).toEqual(MONTH);
      expect(refused).toContain(GONE);
      expect(afterRefusal).toEqual([]);
      expect(shown(again, MONTH)).toEqual([]);
    },
  );

  it("Given a month whose jobs are still on their way, when its numbers are refused and the jobs then land, then no job shows with no network", async () => {
    const page = await openMonth();
    const late = held();
    api.routes.searchJobs = late.route;
    api.routes.getMonthInsights = () => bad("permission_denied", 403);
    await readAgain();

    late.answer(jobsPage([job(1)]));
    await settle();
    await noNetwork();

    expect(shown(page, MONTH)).toEqual([]);
  });

  it("Given two months read before, when one's numbers are refused, then the other shows no job with no network", async () => {
    keepFresh();
    await open(MonthRoute, { month: "2026-10" });
    await leave();
    await openMonth();
    api.routes.getMonthInsights = () => bad("permission_denied", 403);
    await readNumbers();
    await leave();

    seen.offline = true;
    for (const id of Object.keys(api.routes)) api.routes[id] = offline;
    const other = await open(MonthRoute, { month: "2026-10" });

    expect(shown(other, ["Maria Lopez", "Mike", "$180"])).toEqual([]);
  });

  it.each([
    ["the list", "searchJobs"],
    ["the numbers", "getMonthInsights"],
  ])(
    "Given a month gone because %s was refused, when access is back and the month is opened again right away, then the jobs show",
    async (_, id) => {
      keepFresh();
      const page = await openMonth();
      const allowed = api.routes[id] as (typeof api.routes)[string];
      await answerWith(id, () => bad("permission_denied", 403));
      const refused = shown(page, MONTH);
      await leave();

      api.routes[id] = allowed;
      const again = await openMonth();

      expect(refused).toEqual([]);
      expect(shown(again, MONTH)).toEqual(MONTH);
    },
  );

  it("Given a month gone because its numbers were refused, when they are read again with access back, then the jobs show", async () => {
    keepFresh();
    const page = await openMonth();
    await answerWith("getMonthInsights", () => bad("permission_denied", 403));
    const refused = shown(page, MONTH);

    await answerWith("getMonthInsights", month);

    expect(refused).toEqual([]);
    expect(shown(page, MONTH)).toEqual(MONTH);
  });
});

describe("the numbers", () => {
  // `not_found` is a pin: only the two other codes are new.
  it.each(
    [
      { screen: "a month", openIt: openMonth, id: "getMonthInsights", holds: MONTH },
      { screen: "the months list", openIt: openMonths, id: "listHistoryMonths", holds: MONTHS },
    ].flatMap((one) => REFUSALS.map(([code, status]) => ({ ...one, code, status }))),
  )(
    'Given $screen, when its numbers are refused ($code), then "You no longer have access to this business." shows and no amount does',
    async ({ openIt, id, holds, code, status }) => {
      const page = await openIt();
      const before = shown(page, holds);

      await answerWith(id, () => bad(code, status));

      expect(before).toEqual(holds);
      expect(page.text()).toContain(GONE);
      expect(page.text()).not.toContain("$");
    },
  );
});

describe("month totals", () => {
  /** A weak network: the numbers get no answer, the jobs do. */
  const noNumbers = () => {
    api.routes.getMonthInsights = offline;
  };
  const JOB = ["Maria Lopez", "Mike", "$180"];

  it.each(REFUSALS)(
    'Given a month, when its numbers are refused (%s) and the next read has no network, then "You no longer have access to this business." still shows and no amount does',
    async (code, status) => {
      const page = await openMonth();
      const before = shown(page, MONTH);
      await answerWith("getMonthInsights", () => bad(code, status));

      noNumbers();
      await readAgain();

      expect(before).toEqual(MONTH);
      expect(page.text()).toContain(GONE);
      expect(page.text()).not.toContain("$");
    },
  );

  it("Given two months read before, when one's numbers are refused, then the other shows no amount with no network", async () => {
    api.routes.getMonthInsights = ({ query }) => monthNamed(query?.month ?? "2026-11");
    const openOther = () => open(MonthRoute, { month: "2026-10" });
    const before = shown(await openOther(), MONTH);
    await leave();
    await openMonth();
    await answerWith("getMonthInsights", () => bad("permission_denied", 403));
    await leave();

    noNumbers();
    const other = await openOther();

    expect(before).toEqual(MONTH);
    expect(other.text()).not.toContain("$");
  });

  it.each(
    REFUSALS.flatMap(([code, status]) => NO_ANSWERS.map((way) => ({ ...way, code, status }))),
  )(
    "Given the months list, when it is refused ($code) and the next read $way, then the same line still shows and no amount does",
    async ({ code, status, ...way }) => {
      const page = await openMonths();
      const before = shown(page, MONTHS);
      await answerWith("listHistoryMonths", () => bad(code, status));

      await loseAll(way);

      expect(before).toEqual(MONTHS);
      expect(page.text()).toContain(GONE);
      expect(page.text()).not.toContain("$");
    },
  );

  it.each([
    { screen: "month", openIt: openMonth, id: "getMonthInsights", answer: month, holds: MONTH },
    {
      screen: "months list",
      openIt: openMonths,
      id: "listHistoryMonths",
      answer: months,
      holds: MONTHS,
    },
  ])(
    "Given a refused $screen, when access is back and it is opened again right away, then the amounts show",
    async ({ openIt, id, answer, holds }) => {
      keepFresh();
      const page = await openIt();
      await answerWith(id, () => bad("permission_denied", 403));
      const refused = shown(page, holds);
      await leave();

      api.routes[id] = answer;
      const again = await openIt();

      expect(refused).toEqual([]);
      expect(shown(again, holds)).toEqual(holds);
    },
  );

  it("Given a month's jobs under two filters, when the jobs under one are asked again, the screen is left and the refusal then lands, then no job shows under the other with no network", async () => {
    const other = await openMonth();
    await other.press("Closed");
    const before = shown(other, JOB);
    const late = held();
    await settle(LONG_AGO_MS);
    api.routes.searchJobs = late.route;
    const asked = api.asked("searchJobs").length;
    const left = await openMonth();
    const askedAgain = api.asked("searchJobs").length - asked;
    await left.close();

    late.answer(bad("permission_denied", 403));
    await settle();
    await noNetwork();

    expect(before).toEqual(JOB);
    expect(askedAgain).toBe(1);
    expect(shown(other, JOB)).toEqual([]);
  });

  it("Given two months read before, when one is left and its numbers' refusal then lands, then the other shows no job and no amount with no network", async () => {
    api.routes.getMonthInsights = ({ query }) => monthNamed(query?.month ?? "2026-11");
    const openOther = () => open(MonthRoute, { month: "2026-10" });
    const before = shown(await openOther(), MONTH);
    await leave();
    await openMonth();
    await leave();
    await settle(LONG_AGO_MS);
    const late = held();
    api.routes.getMonthInsights = late.route;
    const asked = api.asked("getMonthInsights").length;
    await openMonth();
    const askedAgain = api.asked("getMonthInsights").slice(asked);
    await leave();

    late.answer(bad("permission_denied", 403));
    await settle();
    seen.offline = true;
    for (const id of Object.keys(api.routes)) api.routes[id] = offline;
    const other = await openOther();

    expect(before).toEqual(MONTH);
    expect(askedAgain.map(({ query }) => query?.month)).toEqual(["2026-11"]);
    expect(shown(other, MONTH)).toEqual([]);
    expect(other.text()).not.toContain("$");
  });
});

describe("permissions", () => {
  it.each([
    { read: "month's numbers", openIt: openMonth, id: "getMonthInsights" },
    { read: "months", openIt: openMonths, id: "listHistoryMonths" },
  ])(
    "Given two businesses read before, when A's $read are refused, then B's month totals stay",
    async ({ openIt, id }) => {
      const asB = () => {
        seen.businesses = { [B]: ["job.view_all"] };
      };
      asB();
      await openMonth();
      await openMonths();
      await leave();
      seen.businesses = { [A]: ["job.view_all"] };
      const refused = await openIt();
      await answerWith(id, () => bad("permission_denied", 403));
      const refusedText = refused.text();
      await leave();

      seen.offline = true;
      for (const one of Object.keys(api.routes)) api.routes[one] = offline;
      asB();
      const bMonth = await openMonth();
      const bMonths = await openMonths();

      expect(refusedText).toContain(GONE);
      expect(shown(bMonth, MONTH)).toEqual(MONTH);
      expect(shown(bMonths, MONTHS)).toEqual(MONTHS);
    },
  );
});

describe("unchanged", () => {
  it.each(
    [
      { screen: "a month", openIt: openMonth, holds: MONTH },
      { screen: "the months list", openIt: openMonths, holds: MONTHS },
    ].flatMap((one) => NO_ANSWERS.map((way) => ({ ...one, ...way }))),
  )(
    "Pin: given $screen with data, when a read $way, then the data stays as today",
    async ({ openIt, holds, ...way }) => {
      const page = await openIt();
      const before = shown(page, holds);

      await loseAll(way);

      expect(before).toEqual(holds);
      expect(shown(page, holds)).toEqual(holds);
    },
  );
});
