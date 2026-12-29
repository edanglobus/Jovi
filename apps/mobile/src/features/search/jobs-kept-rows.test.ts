// Spec: agent-os/specs/2026-12-24-0912-phone-safe-saves, "Jobs (B557)" and "Permissions": the Jobs list
// with its real hook and TanStack Query.
import type { JobsTableRow } from "@jovi/shared";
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
  start,
} from "../../../test/screen.fake";
import { en } from "../../i18n/en";
import { JobsList } from "./screens/JobsList";

vi.mock("../appearance", () => ({ useIsNewLook: () => false }));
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
  ...(await vi.importActual<object>("../shell/sheet-handoff")),
}));
vi.mock("../invoices", async () => (await import("../../../test/screen.fake")).invoices());
vi.mock("../brand", () => ({ Mascot: "Mascot" }));
vi.mock("../new-job", async () => (await import("../../../test/screen.fake")).newJob());
// Its door also exports screens; the list needs only where a job opens.
vi.mock("../tech-job", async () => vi.importActual<object>("../tech-job/routes"));

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const B = "0193b6a0-7c00-7000-8000-000000000009";
const NOW = "2026-12-15T15:00:00.000Z";
const TODAY = "2026-12-15";
const OWNER = ["job.view_all", "team.manage"];
const TECH = ["job.accept", "job.update_status"];

const row = (n: number, customerName: string, parts: Partial<JobsTableRow> = {}): JobsTableRow => ({
  id: `0193b6a0-7c00-7000-8000-0000000001${n}`,
  businessId: A,
  number: 1000 + n,
  status: "accepted",
  urgent: false,
  jobType: { name: "Car lockout", icon: "car" },
  customerId: "0193b6a0-7c00-7000-8000-0000000000d1",
  customerName,
  address: "12 Oak St",
  techId: "0193b6a0-7c00-7000-8000-0000000000d2",
  techName: "Tom",
  start: "2026-12-15T19:00:00.000Z",
  closedAt: null,
  amountCents: null,
  paymentMethod: null,
  unpaidInvoice: null,
  day: TODAY,
  quotedPriceCents: null,
  needsYou: null,
  lateSince: null,
  techPhone: null,
  ...parts,
});

const table = (items: JobsTableRow[], nextCursor: string | null = null) =>
  good({
    items,
    nextCursor,
    timeZone: "America/New_York",
    today: TODAY,
    // A page here is either all late jobs (the Needs you group) or all of today's.
    groups: items.length
      ? [{ day: items[0]?.needsYou ? null : TODAY, jobs: items.length, totalCents: 0 }]
      : [],
    totals: {
      jobs: 23,
      totalCents: 298_000,
      paidCents: 298_000,
      unpaidCents: 0,
      stillToDoCents: 0,
    },
    needsYouJobs: 0,
    allJobs: 23,
  });

const own = (items: JobsTableRow[]) => good({ items, nextCursor: null, totals: [] });

let api: ReturnType<typeof fakeRoutes>;

beforeEach(async () => {
  await start(NOW);
  seen.businesses = { [A]: OWNER };
  api = fakeRoutes({
    getBusinessTimeZone: () => good({ timeZone: "America/New_York" }),
    searchJobsTable: () => table([row(11, "Linda Park")]),
    searchJobs: () => own([row(11, "Linda Park")]),
  });
});
afterEach(async () => {
  await leave();
  vi.useRealTimers();
});

const names = (page: Page) => page.rows().map((one) => one.title);
const has = (page: Page, name: string) => names(page).some((title) => title.includes(name));
async function chip(page: Page, id: string) {
  const [chips] = page.parts("FilterChips");
  const press = chips?.onPress as (id: string) => void;
  press(id);
  await settle();
}
/** The table's next answer waits until the test gives it. */
function hold(route = "searchJobsTable") {
  const next = held();
  api.routes[route] = next.route;
  return async (answer: unknown) => {
    next.answer(answer);
    await settle();
  };
}

describe("Jobs keeps its rows", () => {
  it("Given rows on screen, when a chip is pressed, then the same rows stay until the answer comes, then the new rows show, and no loading card in between", async () => {
    const page = await open(JobsList);
    const before = page.rows();
    const answer = hold();

    await chip(page, "in_progress");
    const between = { rows: page.rows(), words: page.words() };
    await answer(table([row(12, "Ben Ross")]));

    expect(between.rows).toEqual(before);
    expect(between.words).not.toContain(en["search.loading"]);
    expect(has(page, "Ben Ross")).toBe(true);
    expect(has(page, "Linda Park")).toBe(false);
  });

  it.each([
    [403, "permission_denied"],
    [404, "not_found"],
  ])(
    "Given rows kept on screen, when the answer is 403 or 404, then no job stays on screen (%i)",
    async (status, code) => {
      const page = await open(JobsList);
      const answer = hold();
      await chip(page, "in_progress");
      const between = names(page);

      await answer(bad(code, status));

      expect(between).toHaveLength(1);
      expect(names(page)).toEqual([]);
      expect(page.words()).toContain(en["search.failed"]);
    },
  );

  it("Given a refused list, when another chip is pressed, then the loading card shows and no older row comes back", async () => {
    const page = await open(JobsList);
    api.routes.searchJobsTable = () => bad("permission_denied", 403);
    await chip(page, "in_progress");
    hold();

    await chip(page, "canceled");

    expect(page.words()).toContain(en["search.loading"]);
    expect(names(page)).toEqual([]);
  });

  it("Given an empty list, when a chip is pressed, then the loading card shows, not the empty words of the new chip", async () => {
    const page = await open(JobsList);
    api.routes.searchJobsTable = () => table([]);
    await chip(page, "canceled");
    hold();

    await chip(page, "in_progress");

    expect(page.words()).toContain(en["search.loading"]);
    expect(page.words()).not.toContain(en["search.empty"]);
  });

  it("Given rows kept on screen, when the answer has no jobs, then the empty card shows; when none comes, then the offline card", async () => {
    const page = await open(JobsList);
    let answer = hold();
    await chip(page, "canceled");
    const keptForEmpty = names(page);
    await answer(table([]));
    const emptied = { rows: names(page), words: page.words() };

    api.routes.searchJobsTable = () => table([row(11, "Linda Park")]);
    await chip(page, "all");
    answer = hold();
    await chip(page, "in_progress");
    const keptForNone = names(page);
    await answer(bad("service_unavailable"));

    expect(keptForEmpty).toHaveLength(1);
    expect(emptied.rows).toEqual([]);
    expect(emptied.words).toContain(en["search.empty"]);
    expect(keptForNone).toHaveLength(1);
    expect(names(page)).toEqual([]);
    expect(page.words()).toContain(en["search.offline"]);
  });

  it.each([
    ["offline", () => bad("service_unavailable")],
    ["failed", () => bad("internal_error", 500)],
  ] as const)(
    "Given the %s card after rows, when another chip or Try again is pressed, then the loading card shows and no older row comes back",
    async (card, none) => {
      const page = await open(JobsList);
      api.routes.searchJobsTable = none;
      await chip(page, "in_progress");
      const failed = { rows: names(page), words: page.words() };
      hold();

      void (seen.client as { refetchQueries(of: object): Promise<void> }).refetchQueries({
        queryKey: ["jobsSearch"],
      });
      await settle();
      const again = { rows: names(page), words: page.words() };
      await chip(page, "canceled");

      expect(failed.rows).toEqual([]);
      expect(failed.words).toContain(en[`search.${card}`]);
      expect(again.rows).toEqual([]);
      expect(names(page)).toEqual([]);
      expect(page.words()).toContain(en["search.loading"]);
    },
  );

  it("Given rows kept on screen, then the jobs and total line is not shown until the answer comes", async () => {
    const page = await open(JobsList);
    await chip(page, "in_progress");
    const before = page.text();
    const answer = hold();

    await chip(page, "canceled");
    const between = { rows: names(page), text: page.text() };
    await answer(table([row(12, "Ben Ross")]));

    expect(before).toContain("23 jobs");
    expect(between.rows).toHaveLength(1);
    expect(between.text).not.toContain("23 jobs");
    expect(between.text).not.toContain("$2,980");
    expect(page.text()).toContain("23 jobs");
  });

  it("Given a late job kept on screen, then its minutes late are the same as before the press", async () => {
    const late = row(11, "Linda Park", {
      start: "2026-12-15T14:40:00.000Z",
      lateSince: "2026-12-15T14:40:00.000Z",
      needsYou: "late",
    });
    api.routes.searchJobsTable = () => table([late]);
    const page = await open(JobsList);
    const before = page.rows()[0]?.line;
    hold();
    await settle(10 * 60_000);

    await chip(page, "in_progress");

    expect(before).toContain("20");
    expect(page.rows()[0]?.line).toBe(before);
  });

  it("Given rows kept on screen, when the end of the list is reached, then no next page is asked for", async () => {
    api.routes.searchJobsTable = () => table([row(11, "Linda Park")], "page-2");
    const page = await open(JobsList);
    hold();
    await chip(page, "in_progress");
    const asked = api.asked("searchJobsTable").length;

    page.scrollToEnd();
    await settle();

    expect(names(page)).toHaveLength(1);
    expect(api.asked("searchJobsTable")).toHaveLength(asked);
  });
});

describe("permissions", () => {
  it("Given an owner's rows on screen, when the right to see all jobs is taken away, then none of those rows is kept", async () => {
    const page = await open(JobsList);
    const before = names(page);
    hold("searchJobs");

    seen.businesses = { [A]: TECH };
    await settle();

    expect(before).toHaveLength(1);
    expect(names(page)).toEqual([]);
    expect(page.words()).toContain(en["search.loading"]);
  });

  it("Given an owner's rows kept on screen, when the right to see all jobs is taken away before the answer, then none of those rows is kept", async () => {
    const page = await open(JobsList);
    hold();
    await chip(page, "in_progress");
    const kept = names(page);
    hold("searchJobs");

    seen.businesses = { [A]: TECH };
    await settle();

    expect(kept).toHaveLength(1);
    expect(names(page)).toEqual([]);
  });

  it("Given another business, time zone or day, when the list is asked again, then no row of the last one is kept", async () => {
    const changes: [string, () => unknown][] = [
      [
        "business",
        () => {
          seen.businesses = { [B]: OWNER, [A]: OWNER };
        },
      ],
      [
        "time zone",
        () => {
          api.routes.getBusinessTimeZone = () => good({ timeZone: "America/Chicago" });
          void (seen.client as { refetchQueries(of: object): Promise<void> }).refetchQueries({
            queryKey: ["businessTimeZone"],
          });
        },
      ],
      [
        "day",
        () => {
          vi.setSystemTime(new Date("2026-12-16T15:00:00.000Z"));
        },
      ],
    ];

    for (const [what, change] of changes) {
      api.routes.getBusinessTimeZone = () => good({ timeZone: "America/New_York" });
      api.routes.searchJobsTable = () => table([row(11, "Linda Park")]);
      seen.businesses = { [A]: OWNER };
      const page = await open(JobsList);
      expect(names(page), what).toHaveLength(1);
      hold();

      await change();
      await settle();

      expect(names(page), what).toEqual([]);
      await leave();
    }
  });

  it("Given a tech's own list, when a chip is pressed, then their rows stay the same way and `searchJobsTable` is never asked", async () => {
    seen.businesses = { [A]: TECH };
    const page = await open(JobsList);
    const before = page.rows();
    const answer = hold("searchJobs");

    await chip(page, "in_progress");
    const between = page.rows();
    await answer(own([row(12, "Ben Ross")]));

    expect(before).toHaveLength(1);
    expect(between).toEqual(before);
    expect(has(page, "Ben Ross")).toBe(true);
    expect(api.asked("searchJobsTable")).toEqual([]);
  });
});

// Spec: agent-os/specs/2026-12-26-1745-app-speed, "Jobs list and job pages"
it("Given the Jobs list, when it opens, then it reads the business's time zone and never asks for the month's numbers", async () => {
  const month = vi.fn(() => bad("not_found", 404));
  api.routes.getMonthInsights = month;

  const page = await open(JobsList);

  expect(has(page, "Linda Park")).toBe(true);
  expect(month).not.toHaveBeenCalled();
});
