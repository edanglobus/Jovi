// Spec: agent-os/specs/2026-12-26-1500-job-panel-refused (B699), "A linked job": a job of the page's own
// business opened by its link or from Today, that the list doesn't hold. The API and the signed in person
// are fakes. Now is 2:10 PM, Tuesday Dec 22 2026, Chicago.
import type { BoardJob, JobsTableRow } from "@jovi/shared";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  OnAppClient,
  REFUSALS,
  refuse,
  seenSince,
  startAppClient,
} from "../../../test/after-refusal.fake";
import { board } from "../../../test/board.fake";
import { jobOf, onJob, setUpCalendar, world } from "../../../test/calendar-page.fake";
import { panel } from "../../../test/close-job.fake";
import {
  A,
  api,
  button,
  detailsOf,
  dialog,
  host,
  inDialog,
  job,
  kevin,
  later,
  linda,
  manyJobs,
  ok,
  openFresh,
  page,
  press,
  settle,
  setUp,
  tearDown,
  words,
} from "../../../test/jobs-page.fake";
import { createFakeLiveJobs } from "../../../test/live-jobs.fake";
import { DashboardPage } from "../dashboard";
import { JobsPage, jobsSearch } from ".";

vi.mock("../../config", () => ({ getConfig: () => ({}) }));
vi.mock("../../api", async () => (await import("../../../test/jobs-page.fake")).fakeApi);
vi.mock("../auth", async () => {
  const { fakeAuth } = await import("../../../test/jobs-page.fake");
  const { liveJobs } = createFakeLiveJobs("live");
  return { ...fakeAuth, getWebAuth: () => ({ liveJobs }) };
});

const NOT_OPEN = "This job didn't open";
const title = () => (dialog() ? words(dialog()?.querySelector("h2")) : null);
const isNumberAsk = (body: Record<string, unknown>) => String(body.q ?? "").startsWith("#");
const numberAsks = () => api.asked.filter(isNumberAsk);

/** The list has Linda's job; a search by number answers these pages, one after the other. */
function serve(...found: JobsTableRow[][]) {
  const list = page([linda()]);
  api.table = (body) => {
    if (!isNumberAsk(body)) return list;
    const at = body.cursor === undefined ? 0 : Number(String(body.cursor).replace("page-", ""));
    const nextCursor = at + 1 < found.length ? `page-${at + 1}` : null;
    return page(found[at] ?? [], { nextCursor });
  };
}
/** Every ask for this job's number, page by page. */
const pagesAsked = (row: JobsTableRow, ...cursors: string[]) =>
  [undefined, ...cursors].map((cursor) => ({
    businessId: A,
    q: `#${row.number}`,
    limit: 100,
    ...(cursor && { cursor }),
  }));

/** Opens Jobs by the link of this job. */
async function openLink(row: JobsTableRow) {
  api.answers.getJobDetail = detailsOf([row]);
  const top = createRootRoute();
  const jobs = createRoute({
    getParentRoute: () => top,
    path: "/jobs",
    validateSearch: jobsSearch,
    component: JobsPage,
  });
  const router = createRouter({
    routeTree: top.addChildren([jobs]),
    history: createMemoryHistory({ initialEntries: [`/jobs?job=${row.id}`] }),
  });
  await openFresh(
    <OnAppClient>
      <RouterProvider router={router} />
    </OnAppClient>,
  );
}

beforeEach(() => {
  setUp();
  startAppClient();
});
afterEach(tearDown);

describe("a job opened by its link", () => {
  it.each(REFUSALS)(
    "Given a job of the page's own business opened by its link and not in the list, when a new read of it is refused (%s), then nothing of it stays in the panel and the list still shows",
    async (code) => {
      const row = job();
      const facts = ["Omar Haddad", "Rekey, 2 locks", `#${row.number}`, "Accepted", "Dani Reyes"];
      serve([row]);
      await openLink(row);
      const held = facts.filter((text) => panel().includes(text));

      await refuse((answer) => {
        api.answers.getJobDetail = answer;
      }, code);

      expect(held).toEqual(facts);
      expect(seenSince(facts, "panel")).toEqual([]);
      expect(title()).toBe(NOT_OPEN);
      expect(words(host)).toContain("Linda Park");
    },
  );

  // A guard: it holds today.
  it("Given the search for its number also finds other jobs, when the link opens, then the panel shows the linked job", async () => {
    const row = job();
    serve([kevin(), row, kevin()]);

    await openLink(row);

    expect(title()).toBe("Omar Haddad");
    expect(panel()).toContain(`#${row.number}`);
  });

  it("Given the linked job is not among the first 100 rows its number finds, then the next page is asked and its panel opens", async () => {
    const row = job();
    serve(manyJobs(100), [row]);

    await openLink(row);

    expect(numberAsks()).toEqual(pagesAsked(row, "page-1"));
    expect(title()).toBe("Omar Haddad");
  });

  it('Given no page has the job, then Jobs says "This job didn\'t open" with Try again, and no page is asked twice', async () => {
    const row = job();
    serve(manyJobs(100), manyJobs(100), [kevin()]);

    await openLink(row);

    expect(dialog()).toBeNull();
    expect(words(host)).toContain(NOT_OPEN);
    expect(button("Try again")).toBeDefined();
    expect(numberAsks()).toEqual(pagesAsked(row, "page-1", "page-2"));
  });

  it('Given the linked job is not on the first 10 pages its number finds, then no more are asked and Jobs says "This job didn\'t open"', async () => {
    const row = job();
    serve(...Array.from({ length: 10 }, () => [kevin()]), [row]);

    await openLink(row);

    expect(numberAsks()).toHaveLength(10);
    expect(dialog()).toBeNull();
    expect(words(host)).toContain(NOT_OPEN);
  });
});

describe("a job pressed on Today", () => {
  /** Today with Omar's job, which only the second page of the search has. */
  async function openToday() {
    tearDown();
    setUpCalendar();
    const omar = jobOf();
    world.jobs = [omar];
    serve(manyJobs(100), [omar.row]);
    api.answers.getBoard = () =>
      ok(board({ day: "2026-12-22", openNow: [onJob(omar)?.job as BoardJob] }));
    await openFresh(
      <OnAppClient>
        <DashboardPage />
      </OnAppClient>,
    );
    return omar.row;
  }
  const pressOmar = () =>
    press(
      [...host.querySelectorAll<HTMLElement>("button")].find((one) =>
        words(one).includes("Omar Haddad"),
      ),
    );

  it("Given a job pressed on Today is not among the first 100 rows its number finds, then the next page is asked and its panel opens", async () => {
    const row = await openToday();

    await pressOmar();

    expect(numberAsks()).toEqual(pagesAsked(row, "page-1"));
    expect(title()).toBe("Omar Haddad");
    // The panel, not the one that waits for the job's row.
    expect(panel()).toContain(`#${row.number}`);
  });

  it("Given its first page is on its way, when the panel is closed, then no next page is asked", async () => {
    const row = await openToday();
    const { table } = api;
    const first = later();
    api.table = (body) => (numberAsks().length === 1 ? first.promise : table(body));
    await pressOmar();

    await press(inDialog("Close"));
    first.answer(page(manyJobs(100), { nextCursor: "page-1" }));
    await settle();

    expect(dialog()).toBeNull();
    expect(numberAsks()).toEqual(pagesAsked(row));
  });
});
