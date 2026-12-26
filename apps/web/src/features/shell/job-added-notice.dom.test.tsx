// Spec: agent-os/specs/2026-12-25-1900-owner-sees-added-by (B438), "Owner, web: the notice". The bell
// and the Jobs page under one router, with the route's real search check; the API and the signed in
// person are fakes. The bell's panel and the job's are both dialogs: only one is open at a time here.
import type { JobsTableRow, ListedNotification } from "@jovi/shared";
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
  auth,
  B,
  button,
  detailsOf,
  dialog,
  failed,
  filterBy,
  host,
  job,
  lastAsk,
  linda,
  NOW,
  OWNER,
  ok,
  open,
  openButton,
  page,
  press,
  pressEscape,
  readAgain,
  renderAgain,
  rowOf,
  sentTo,
  setUp,
  tearDown,
  words,
} from "../../../test/jobs-page.fake";
import { JobsPage, jobsSearch } from "../jobs";
import { NotificationsBell } from "../notifications";
import { LinkProvider, RouterLink } from "../ui";

vi.mock("../../api", async () => (await import("../../../test/jobs-page.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/jobs-page.fake")).fakeAuth);

const NOTE = "0193b6a0-7c00-7000-8000-0000000000f1";
const OPEN_JOB = "This customer already has an open job";
/** The words are the builder's: a sentence that says this job is gone or didn't open. */
const SAYS_SO = /this job[^.]*(gone|n.t|not|no longer)|(n.t|not)[^.]*this job/i;
const BY_DANI = { techName: "Dani Reyes", startsAt: NOW, customerHasOpenJob: false };

let added: JobsTableRow;
const urlOf = (row: JobsTableRow) => `/jobs?job=${row.id}`;
const notice = (parts: Partial<ListedNotification> = {}): ListedNotification => ({
  id: NOTE,
  businessId: A,
  category: "job_added",
  jobId: added.id,
  createdAt: NOW,
  readAt: null,
  businessName: "Rossi Locksmith",
  jobTitle: "Rekey",
  jobNumber: null,
  amountCents: null,
  exportId: null,
  addedJob: BY_DANI,
  ...parts,
});
const listNotices = (...items: ListedNotification[]) => {
  api.answers.listNotifications = () => ok({ items, nextCursor: null });
};
const notices = () => [...(dialog()?.querySelectorAll<HTMLElement>("li") ?? [])];
const linkIn = (row: Element | undefined) => row?.querySelector("a");
const title = () => words(dialog()?.querySelector("h2"));
/** What each chip says, by its x. */
const chips = () =>
  [...host.querySelectorAll('button[aria-label^="Remove "]')].map((one) =>
    one.getAttribute("aria-label")?.replace("Remove ", ""),
  );

async function openAt(at: string) {
  const top = createRootRoute({
    component: () => (
      <LinkProvider value={RouterLink}>
        <NotificationsBell />
        <Outlet />
      </LinkProvider>
    ),
  });
  const home = createRoute({ getParentRoute: () => top, path: "/", component: () => null });
  const jobs = createRoute({
    getParentRoute: () => top,
    path: "/jobs",
    validateSearch: jobsSearch,
    component: JobsPage,
  });
  const router = createRouter({
    routeTree: top.addChildren([home, jobs]),
    history: createMemoryHistory({ initialEntries: [at] }),
  });
  await open(<RouterProvider router={router} />);
  return { url: () => router.state.location.href };
}
const openBell = () => press(button("Notifications"));

beforeEach(() => {
  setUp();
  added = job();
  const other = linda();
  api.table = () => page([added, other]);
  api.answers.getJobDetail = detailsOf([added, other]);
  api.answers.readNotification = () => ok({ notification: {} });
  listNotices(notice());
});
afterEach(tearDown);

describe("the job_added notice", () => {
  it('Given a `job_added` notice, then its row says "Dani Reyes added a job", and with no name "Job added by a tech"', async () => {
    listNotices(notice(), notice({ id: added.id, addedJob: { ...BY_DANI, techName: null } }));
    await openAt("/");

    await openBell();

    expect(words(notices()[0])).toContain("Dani Reyes added a job");
    expect(words(notices()[1])).toContain("Job added by a tech");
  });

  it('Given the customer had another open job, then the row says "This customer already has an open job"; else it does not', async () => {
    listNotices(
      notice({ addedJob: { ...BY_DANI, customerHasOpenJob: true } }),
      notice({ id: added.id }),
    );
    await openAt("/");

    await openBell();

    expect(words(notices()[0])).toContain(OPEN_JOB);
    expect(words(notices()[1])).not.toContain(OPEN_JOB);
  });

  it.each([
    ["", () => ok({ notification: {} })],
    ["; given marking it read fails, then the job still opens", () => failed("internal")],
  ])(
    "Given the row is pressed, then Jobs opens with that job's panel, the bell's panel closes and the notice is marked read%s",
    async (_, answer) => {
      vi.spyOn(console, "warn").mockImplementation(() => undefined);
      api.answers.readNotification = answer;
      const at = await openAt("/");
      await openBell();

      await press(linkIn(notices()[0]));

      expect(at.url()).toBe(urlOf(added));
      expect(title()).toBe("Omar Haddad");
      expect(button("Notifications")?.getAttribute("aria-expanded")).toBe("false");
      expect(sentTo("readNotification").map((one) => one.input.params)).toEqual([
        { notificationId: NOTE },
      ]);
      vi.restoreAllMocks();
    },
  );

  // B708 changed the second half: a row of another business was no link before.
  it("Given `addedJob` is null, then the row is no link, and given Jobs shows another business, then it opens the job there", async () => {
    auth.businesses = { [A]: OWNER, [B]: OWNER };
    listNotices(
      notice(),
      notice({ id: added.id, addedJob: null }),
      notice({ id: B, businessId: B }),
    );
    await openAt("/");

    await openBell();

    expect(notices().map((row) => linkIn(row)?.getAttribute("href"))).toEqual([
      urlOf(added),
      undefined,
      `${urlOf(added)}&business=${B}`,
    ]);
  });

  it("Given Jobs is open with a filter, when the notice is pressed, then the filter stays", async () => {
    await openAt("/jobs");
    await filterBy("Cash");
    await openBell();

    await press(linkIn(notices()[0]));

    expect(title()).toBe("Omar Haddad");
    expect(chips()).toEqual(["Cash"]);
    expect(lastAsk()).toMatchObject({ paymentMethods: ["cash"] });
  });
});

describe("/jobs?job=<id>", () => {
  it("Given `/jobs?job=<id>` and the list does not hold the job, then its panel opens all the same", async () => {
    const number = `#${added.number}`;
    const other = linda();
    api.table = (body) => page([body.q === number ? added : other]);

    await openAt(urlOf(added));

    expect(title()).toBe("Omar Haddad");
    expect(api.asked).toContainEqual(expect.objectContaining({ businessId: A, q: number }));
    expect(words(host)).toContain("Linda Park");
  });

  it.each([
    ["it is closed", pressEscape, null],
    ["another job is opened", () => press(openButton(rowOf("Linda Park"))), "Linda Park"],
    ["a filter is picked", () => filterBy("Cash"), null],
  ])(
    "Given that panel is open, when %s, then the URL is `/jobs` and it does not open again",
    async (_, act, next) => {
      const at = await openAt(urlOf(added));
      expect(title()).toBe("Omar Haddad");

      await act();
      await readAgain();
      await renderAgain();

      expect(at.url()).toBe("/jobs");
      expect(dialog() && title()).toBe(next);
    },
  );

  it("Given that panel is open, when Jobs shows another business, then the URL is `/jobs` and the new business is never asked for the job", async () => {
    const at = await openAt(urlOf(added));
    expect(title()).toBe("Omar Haddad");

    auth.businesses = { [B]: OWNER };
    api.table = () => page([]);
    await readAgain();
    await renderAgain();

    expect(lastAsk()).toMatchObject({ businessId: B });
    expect(at.url()).toBe("/jobs");
    expect(dialog()).toBeNull();
    expect(sentTo("getJobDetail").map((one) => one.input.query?.businessId)).not.toContain(B);
  });

  it("Given `job` is not an id, or `month`, `view` or `estimates` is there too, then no job opens", async () => {
    const good = jobsSearch({ job: added.id });
    const opened = [];
    for (const search of [
      "?job=nope",
      `?month=2026-11&job=${added.id}`,
      `?view=unpaid&job=${added.id}`,
      `?estimates=waiting&job=${added.id}`,
    ]) {
      tearDown();
      setUp();
      await openAt(`/jobs${search}`);
      if (dialog() || sentTo("getJobDetail").length > 0) opened.push(search);
    }

    expect(good).toEqual({ job: added.id });
    expect(opened).toEqual([]);
  });

  it.each(["not_found", "permission_denied", "internal"])(
    "Given the job is gone or can't be read (%s), then a banner says so with Try again, and the list shows",
    async (code) => {
      api.table = (body) => page(body.q === undefined ? [linda()] : [added]);
      api.answers.getJobDetail = () => failed(code);
      await openAt(urlOf(added));
      const shown = { panel: dialog(), list: words(host), again: button("Try again") };
      api.answers.getJobDetail = detailsOf([added]);

      await press(shown.again);

      expect(shown.panel).toBeNull();
      expect(shown.list).toContain("Linda Park");
      expect(shown.list).toMatch(SAYS_SO);
      expect(title()).toBe("Omar Haddad");
    },
  );
});
