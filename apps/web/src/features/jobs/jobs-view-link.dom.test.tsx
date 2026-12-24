// Spec: agent-os/specs/2026-12-24-0530-insights-to-act-on (B463), "Jobs from a link": the Jobs page
// under a router with the real route's search check. Month drills: jobs-filters.dom.test.tsx.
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
  filterBy,
  lastAsk,
  OWNER,
  open,
  pickedView,
  press,
  settle,
  setUp,
  tearDown,
  view,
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
      business: async () => {
        person.businesses = { [B]: OWNER };
        for (const listener of [...person.listeners]) listener();
        await settle();
      },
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
