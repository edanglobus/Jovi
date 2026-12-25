// Spec: agent-os/specs/2026-12-24-0530-insights-to-act-on (B463), "Jobs from a link": the Jobs page
// under a router with the real route's search check. Month drills: jobs-filters.dom.test.tsx.
// `/jobs?estimates=waiting`: agent-os/specs/2026-12-25-1830-web-estimate-waiting (B594).
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { useSyncExternalStore } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  A,
  api,
  B,
  button,
  cell,
  detailsOf,
  dialog,
  filterBy,
  host,
  inDialog,
  job,
  kevin,
  lastAsk,
  lines,
  named,
  OWNER,
  ok,
  open,
  openButton,
  page,
  pickedView,
  press,
  rowOf,
  rows,
  search,
  sentTo,
  settle,
  setUp,
  setWindowWidth,
  tearDown,
  unpaidInvoice,
  view,
  words,
} from "../../../test/jobs-page.fake";
import { JobsPage, jobsSearch } from ".";

// The signed in person's businesses as a store, so a business change reaches the shown page.
const person = vi.hoisted(() => ({
  businesses: {} as Record<string, string[]>,
  listeners: new Set<() => void>(),
}));
vi.mock("../../api", async () => (await import("../../../test/jobs-page.fake")).fakeApi);
vi.mock("../auth", () => ({
  useUserId: () => null,
  useBusinesses: () =>
    useSyncExternalStore(
      (listener) => {
        person.listeners.add(listener);
        return () => person.listeners.delete(listener);
      },
      () => person.businesses,
    ),
}));

const PLAIN = { businessId: A, limit: 25, withUnpaid: true };
const UNPAID = { ...PLAIN, unpaid: true };
const WAITING = { ...PLAIN, estimateWaiting: true };
const WAITING_URL = "/jobs?estimates=waiting";
const WAITING_CHIP = "Waiting, of your last 10 estimates";
/** What each chip says, by its x. */
const chips = () =>
  [...host.querySelectorAll('button[aria-label^="Remove "]')].map((one) =>
    one.getAttribute("aria-label")?.replace("Remove ", ""),
  );
const changeBusiness = async () => {
  person.businesses = { [B]: OWNER };
  for (const listener of [...person.listeners]) listener();
  await settle();
};

async function openAt(at: string) {
  const top = createRootRoute();
  const jobs = createRoute({
    getParentRoute: () => top,
    path: "/jobs",
    validateSearch: jobsSearch,
    component: JobsPage,
  });
  const router = createRouter({
    routeTree: top.addChildren([jobs]),
    history: createMemoryHistory({ initialEntries: [at] }),
  });
  await open(<RouterProvider router={router} />);
  return {
    url: () => router.state.location.href,
    back: async () => {
      router.history.back();
      await settle();
    },
  };
}

beforeEach(() => {
  setUp();
  person.businesses = { [A]: OWNER };
});
afterEach(tearDown);

describe("web Jobs from a link", () => {
  it("Given `/jobs?view=unpaid`, then the table asks for unpaid jobs only and Unpaid is the picked view", async () => {
    await openAt("/jobs?view=unpaid");

    expect(api.asked).toEqual([UNPAID]);
    expect(pickedView()).toEqual(["Unpaid"]);
  });

  it("Given it is open, when another view is picked, filters are cleared or the business changes, then the URL is `/jobs` and Unpaid is no longer asked", async () => {
    const changes = {
      view: () => press(view("Needs you")),
      // "Clear all" needs a chip, which the view alone is not. The date keeps the view and its URL.
      clear: async () => {
        await filterBy("Last 7 days");
        expect(pickedView()).toEqual(["Unpaid"]);
        await press(button("Clear all"));
      },
      filter: () => filterBy("Done"),
      business: changeBusiness,
    };

    for (const [name, change] of Object.entries(changes)) {
      tearDown();
      setUp();
      person.businesses = { [A]: OWNER };
      const page = await openAt("/jobs?view=unpaid");
      expect(pickedView(), name).toEqual(["Unpaid"]);

      await change();

      expect(page.url(), name).toBe("/jobs");
      expect(lastAsk().unpaid, name).toBeUndefined();
    }
  });

  it("Given another view was picked, when the owner goes Back, then Unpaid is asked again", async () => {
    const page = await openAt("/jobs?view=unpaid");
    await press(view("Needs you"));

    await page.back();

    expect(page.url()).toBe("/jobs?view=unpaid");
    expect(lastAsk()).toEqual(UNPAID);
    expect(pickedView()).toEqual(["Unpaid"]);
  });

  // Holds today too: a guard for the line above.
  it("Given `/jobs?view=other`, then it is the plain list", async () => {
    await openAt("/jobs?view=other");

    expect(lastAsk()).toEqual(PLAIN);
    expect(pickedView()).toEqual(["All jobs"]);
  });

  it("Given a month drill link, then it works as before", async () => {
    await openAt("/jobs?month=2026-11&payment=cash&view=unpaid");

    expect(lastAsk()).toMatchObject({ paymentMethods: ["cash"] });
    expect(lastAsk().unpaid).toBeUndefined();
  });
});

describe("web Jobs whose estimate waits", () => {
  it('Given `/jobs?estimates=waiting`, then the table asks with `estimateWaiting: true` and one chip says "Waiting, of your last 10 estimates"', async () => {
    await openAt(WAITING_URL);

    expect(api.asked).toEqual([WAITING]);
    expect(chips()).toEqual([WAITING_CHIP]);
    expect(pickedView()).toEqual(["All jobs"]);
  });

  it.each([
    ["×", () => press(button(`Remove ${WAITING_CHIP}`)), A],
    ["Clear all", () => press(button("Clear all")), A],
    ["a business change", changeBusiness, B],
  ])(
    "Given it is open, when × or Clear all is pressed or the business changes (%s), then the URL is `/jobs` and the filter is no longer asked",
    async (_, change, businessId) => {
      const at = await openAt(WAITING_URL);
      expect(lastAsk()).toEqual(WAITING);

      await change();

      expect(at.url()).toBe("/jobs");
      expect(lastAsk()).toEqual({ ...PLAIN, businessId });
      expect(api.asked).not.toContainEqual({ ...WAITING, businessId: B });
      expect(chips()).toEqual([]);
    },
  );

  it.each([
    ["a view", () => press(view("Needs you")), { needsYou: true }, []],
    ["a filter", () => filterBy("Cash"), { paymentMethods: ["cash"] }, ["Cash"]],
    ["a search", () => search("Belmont"), { q: "Belmont" }, []],
  ])(
    "Given it is open, when a view, a filter or a search is picked (%s), then the ask has both and the chip stays",
    async (_, pick, asked, more) => {
      const at = await openAt(WAITING_URL);

      await pick();

      expect(lastAsk()).toEqual({ ...WAITING, ...asked });
      expect(chips()).toEqual([WAITING_CHIP, ...more]);
      expect(at.url()).toBe(WAITING_URL);
    },
  );

  // Holds today too: a guard.
  it("Given `estimates` with another value, then it is the plain list; with `month` or `view` too, then that one wins", async () => {
    await openAt("/jobs?estimates=approved");
    const other = { ask: lastAsk(), chips: chips() };
    tearDown();
    setUp();
    await openAt("/jobs?month=2026-11&estimates=waiting");
    const month = { ask: lastAsk(), chips: chips() };
    tearDown();
    setUp();

    await openAt("/jobs?view=unpaid&estimates=waiting");

    expect(other).toEqual({ ask: PLAIN, chips: [] });
    expect(month.ask).toMatchObject({ doneFrom: "2026-11-01T05:00:00.000Z" });
    expect(month.ask).not.toHaveProperty("estimateWaiting");
    expect(month.chips).toEqual(["Done in November 2026"]);
    expect(lastAsk()).toEqual(UNPAID);
    expect(pickedView()).toEqual(["Unpaid"]);
  });

  it('Given a row with `waitingEstimateCents`, then its amount is that total over "Estimate", also when it has an unpaid invoice', async () => {
    const waits = { waitingEstimateCents: 43_000, quotedPriceCents: 40_000 };
    api.table = () =>
      page([
        job({ ...waits, customerName: "Omar Haddad" }),
        job({ ...waits, customerName: "Ana Lopez", unpaidInvoice: unpaidInvoice() }),
        // A free one is an estimate too, not a missing one.
        job({ ...waits, customerName: "Tom Becker", waitingEstimateCents: 0 }),
      ]);

    await openAt(WAITING_URL);
    const amounts = rows().map((row) => cell(row, "amount"));
    setWindowWidth(899);
    await settle();

    expect(amounts).toEqual([
      ["$430.00", "Estimate"],
      ["$430.00", "Estimate"],
      ["$0.00", "Estimate"],
    ]);
    expect(lines(rowOf("Ana Lopez"))).toEqual(expect.arrayContaining(["$430.00", "Estimate"]));
  });

  it("Given a job of the list is open, when it is canceled from its panel, then the list is read again", async () => {
    person.businesses = { [A]: [...OWNER, "job.cancel", "job.close"] };
    const waiting = kevin({ waitingEstimateCents: 43_000 });
    let listed = [waiting];
    api.table = () => page(listed);
    api.answers.getJobDetail = detailsOf([waiting]);
    api.answers.cancelJob = () => {
      listed = [];
      return ok({ job: {}, techNotified: false });
    };
    await openAt(WAITING_URL);
    await press(openButton(rowOf("Kevin Brooks")));
    expect(dialog()).not.toBeNull();
    const before = api.asked.length;

    await press(inDialog("Cancel job"));
    const check = [...document.querySelectorAll('[role="dialog"], [role="alertdialog"]')].find(
      (one) => words(one.querySelector("h2")).includes("Cancel this job?"),
    );
    await press(check && named(check, "Cancel job"));

    expect(sentTo("cancelJob")).toHaveLength(1);
    expect(api.asked.slice(before)).toEqual([WAITING]);
    // The one row left is the empty table's own.
    expect(rows().map(words)).toEqual([expect.stringContaining("No jobs match these filters")]);
  });
});
