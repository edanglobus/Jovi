// Spec: agent-os/specs/2026-12-26-1510-phone-money-refused (B731): a month and the months list drop what the
// API refuses. The real routes, screens and hooks run on a fake API.
// Now is 2:10 PM, Tuesday Dec 22 2026, Chicago.
import { getMonthInsights, type JobSearchRow, listHistoryMonths, searchJobs } from "@jovi/shared";
import type { QueryClient } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  bad,
  fakeRoutes,
  good,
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
const month = () =>
  good(
    getMonthInsights.response.schema.parse({
      timeZone: ZONE,
      month: "2026-11",
      scope: "business",
      current: numbers,
      previous: numbers,
      myMonth: null,
    }),
  );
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
