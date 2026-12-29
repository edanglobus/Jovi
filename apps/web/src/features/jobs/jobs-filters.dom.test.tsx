// Spec: agent-os/specs/2026-12-22-2006-web-jobs-v4 (B345): Header, views and search, Filter row.
// The whole page with its hooks in happy-dom; the API and the signed in person are fakes
// (test/jobs-page.fake.tsx, with the assumed markup). Now is 2:10 PM, Tuesday Dec 22 2026, Chicago.
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from "@tanstack/react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  A,
  api,
  button,
  CARLOS,
  DANI,
  dialog,
  filterBy,
  host,
  inDialog,
  job,
  lastAsk,
  named,
  never,
  open,
  openFresh,
  page,
  pickedView,
  press,
  search,
  searchBox,
  sentTo,
  settle,
  setUp,
  shown,
  tearDown,
  type,
  view,
  views,
  wait,
  words,
} from "../../../test/jobs-page.fake";
import { JobsPage } from ".";

vi.mock("../../api", async () => (await import("../../../test/jobs-page.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/jobs-page.fake")).fakeAuth);

const FILTER_PARTS = ["statuses", "techIds", "paymentMethods", "from", "to", "q", "needsYou"];
const PLAIN = { businessId: A, limit: 25, withUnpaid: true };

beforeEach(setUp);
afterEach(tearDown);

describe("web Jobs v4 header, views and search", () => {
  it('Given the page, then the title is "Jobs" and the line under it "What needs you first, then day by day."', async () => {
    await open(<JobsPage />);

    const title = host.querySelector("h1");

    expect(words(title)).toBe("Jobs");
    expect(words(title?.nextElementSibling)).toBe("What needs you first, then day by day.");
  });

  it("Given the page opens, then it asks `searchJobsTable` with `businessId` and `limit` 25, `withUnpaid: true`, no status, no date and no `needsYou`, and All jobs is picked", async () => {
    await open(<JobsPage />);

    expect(api.asked).toEqual([PLAIN]);
    expect(pickedView()).toEqual(["All jobs"]);
  });

  it("Given the views, then they are All jobs, Needs you, In progress, Unpaid and Canceled, in that order", async () => {
    await open(<JobsPage />);

    expect(views().map(words)).toEqual([
      "All jobs",
      "Needs you",
      "In progress",
      "Not paid",
      "Canceled",
    ]);
  });

  it('Given `needsYouJobs` is 3, then the view reads "Needs you 3"; given 0 or no answer yet, then "Needs you"', async () => {
    const readFor = async (table: typeof api.table) => {
      api.table = table;
      await openFresh(<JobsPage />);
      return words(view("Needs you"));
    };

    const three = await readFor(() => page([job()], { needsYouJobs: 3 }));
    const none = await readFor(() => page([job()], { needsYouJobs: 0 }));
    const waiting = await readFor(never);

    expect([three, none, waiting]).toEqual(["Needs you 3", "Needs you", "Needs you"]);
  });

  it("Given Needs you, In progress or Canceled is picked, then it asks `needsYou: true`, `statuses` on the way and arrived only, or `statuses` canceled", async () => {
    await open(<JobsPage />);

    await press(view("Needs you"));
    const needsYou = lastAsk();
    await press(view("In progress"));
    const moving = lastAsk();
    await press(view("Canceled"));
    const canceled = lastAsk();

    expect(needsYou).toEqual({ ...PLAIN, needsYou: true });
    expect(moving).toEqual({ ...PLAIN, statuses: ["on_the_way", "arrived"] });
    expect(canceled).toEqual({ ...PLAIN, statuses: ["canceled"] });
    expect(pickedView()).toEqual(["Canceled"]);
  });

  it("Given a Status choice in the Filters drawer, then no view is picked and `needsYou` is not asked; given a view is picked, then the Status choice goes", async () => {
    await open(<JobsPage />);
    await press(view("Needs you"));

    await filterBy("Done");
    const withStatus = { ask: lastAsk(), picked: pickedView(), chip: button("Remove Done") };
    await press(view("Needs you"));

    expect(withStatus.ask).toEqual({ ...PLAIN, statuses: ["done"] });
    expect(withStatus.picked).toEqual([]);
    expect(withStatus.chip).toBeDefined();
    expect(lastAsk()).toEqual({ ...PLAIN, needsYou: true });
    expect(button("Remove Done")).toBeUndefined();
  });

  it("Given the owner types in the search box, then it asks as before: `q` from 2 characters, 250 ms after the last key, in the POST body and never in the URL", async () => {
    await open(<JobsPage />);

    await search("B");
    const oneLetter = api.asked.some((body) => "q" in body);
    type("Belm");
    await wait(200);
    type("Belmont");
    await wait(240);
    const early = api.asked.some((body) => "q" in body);
    await wait(20);
    await settle();

    expect(oneLetter).toBe(false);
    expect(early).toBe(false);
    expect(api.asked.map((body) => body.q).filter(Boolean)).toEqual(["Belmont"]);
    const [call] = sentTo("searchJobsTable");
    expect(call?.method).toBe("post");
    expect(sentTo("searchJobsTable").every(({ input }) => input.query === undefined)).toBe(true);
    expect(window.location.href).not.toContain("Belmont");
  });
});

describe("web Jobs v4 filter row", () => {
  it('Given 8 matching jobs of 128, then it reads "Showing 8 of 128 jobs"', async () => {
    api.table = () => page([job()], { totals: { jobs: 8 }, allJobs: 128 });

    await open(<JobsPage />);

    expect(shown()).toContain("Showing 8 of 128 jobs");
  });

  it("Given every job matches (23 of 23), then no Showing line", async () => {
    api.table = () => page([job()], { totals: { jobs: 23 }, allJobs: 23 });

    await open(<JobsPage />);

    expect(shown()).not.toContain("Showing");
  });

  it('Given a date, a status, two techs and a payment, then each has its own chip, and its x (named "Remove Dani") drops only that one and asks page one again', async () => {
    await open(<JobsPage />);
    await filterBy("This week", "Open", "Carlos Mendez", "Dani", "Cash");
    const names = ["This week", "Open", "Carlos Mendez", "Dani", "Cash"];
    const chips = names.map((name) => button(`Remove ${name}`) !== undefined);
    const before = lastAsk();

    await press(button("Remove Dani"));

    const left = names.filter((name) => button(`Remove ${name}`));
    expect(chips).toEqual([true, true, true, true, true]);
    expect(before.techIds).toEqual([CARLOS, DANI]);
    expect(left).toEqual(["This week", "Open", "Carlos Mendez", "Cash"]);
    expect(lastAsk()).toEqual({ ...before, techIds: [CARLOS] });
    expect("cursor" in lastAsk()).toBe(false);
  });

  it('Given no chip, then "Clear all" does not show, also with a view or a search text', async () => {
    api.table = () => page([job()], { totals: { jobs: 8 }, allJobs: 128 });
    await open(<JobsPage />);
    const row = shown().includes("Showing 8 of 128 jobs");

    const plain = button("Clear all");
    await press(view("In progress"));
    const withView = button("Clear all");
    await search("Belmont");
    const withSearch = button("Clear all");

    expect(row).toBe(true);
    expect([plain, withView, withSearch]).toEqual([undefined, undefined, undefined]);
  });

  it('Given Filters is pressed, then the Filter jobs drawer opens with Date, Status, Technician and Payment, and Reset and "Show 23 jobs" work as before', async () => {
    api.table = () => page([job()], { totals: { jobs: 23 }, allJobs: 23 });
    await open(<JobsPage />);

    await press(button("Filters"));
    const drawer = words(dialog());
    await press(inDialog("Last 7 days"));
    await press(inDialog("Dani"));
    const picked = lastAsk();
    await press(inDialog("Reset"));
    const reset = lastAsk();
    await press(inDialog("Show 23 jobs"));

    for (const part of ["Filter jobs", "Date", "Status", "Technician", "Payment"]) {
      expect(drawer).toContain(part);
    }
    expect(picked).toMatchObject({ techIds: [DANI], from: expect.any(String) });
    expect(reset).toEqual(PLAIN);
    expect(pickedView()).toEqual(["All jobs"]);
    expect(dialog()).toBeNull();
  });

  it("Given Last 7 days is picked on Dec 22, then it asks from the midnight that starts Dec 16 to the midnight that ends Dec 22, also across a clock change", async () => {
    const askedAt = async (now: string) => {
      vi.setSystemTime(new Date(now));
      await openFresh(<JobsPage />);
      await filterBy("Last 7 days");
      return [lastAsk().from, lastAsk().to].map((at) => new Date(String(at)).toISOString());
    };

    const december = await askedAt("2026-12-22T20:10:00.000Z");
    // The clock goes back on Nov 1: Oct 28 starts in CDT (UTC-5), Nov 3 ends in CST (UTC-6).
    const november = await askedAt("2026-11-03T20:10:00.000Z");

    expect(december).toEqual(["2026-12-16T06:00:00.000Z", "2026-12-23T06:00:00.000Z"]);
    expect(november).toEqual(["2026-10-28T05:00:00.000Z", "2026-11-04T06:00:00.000Z"]);
  });

  describe("with a drill from Insights", () => {
    const NOVEMBER = { doneFrom: "2026-11-01T05:00:00.000Z", doneTo: "2026-12-01T06:00:00.000Z" };

    async function openAt(url: string) {
      const top = createRootRoute({ component: Outlet });
      const jobs = createRoute({ getParentRoute: () => top, path: "/jobs", component: JobsPage });
      const router = createRouter({
        routeTree: top.addChildren([jobs]),
        history: createMemoryHistory({ initialEntries: [url] }),
      });
      await open(<RouterProvider router={router} />);
      return router;
    }

    it('Given a chip, then "Clear all" shows; when pressed, then chips, view, search text and drill go and the plain list is asked', async () => {
      const router = await openAt("/jobs?month=2026-11&payment=cash");
      await filterBy("Dani");
      await press(view("Needs you"));
      await search("Belmont");
      const before = lastAsk();

      await press(button("Clear all"));

      expect(before).toMatchObject({ ...NOVEMBER, techIds: [DANI], needsYou: true, q: "Belmont" });
      expect(lastAsk()).toEqual(PLAIN);
      for (const part of FILTER_PARTS) expect(part in lastAsk(), part).toBe(false);
      expect(router.state.location.search).toEqual({});
      expect(searchBox()?.value).toBe("");
      expect(pickedView()).toEqual(["All jobs"]);
      expect(button("Remove Dani")).toBeUndefined();
      expect(button("Clear all")).toBeUndefined();
    });

    it('Given /jobs?month=2026-11&payment=cash from Insights, then the chip "Cash · November 2026" shows and the ask has the drill\'s filters; when its x is pressed, then the page is /jobs without them', async () => {
      const router = await openAt("/jobs?month=2026-11&payment=cash");
      const chip = named(host, "Remove Cash · November 2026");
      const asked = [...api.asked];
      const text = shown();

      await press(chip);

      expect(text).toContain("Cash · November 2026");
      expect(asked).toEqual([{ ...PLAIN, ...NOVEMBER, paymentMethods: ["cash"] }]);
      expect(router.state.location.pathname).toBe("/jobs");
      expect(router.state.location.search).toEqual({});
      expect(lastAsk()).toEqual(PLAIN);
      expect(shown()).not.toContain("November 2026");
    });
  });
});
