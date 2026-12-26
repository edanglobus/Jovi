// Spec: agent-os/specs/2026-12-26-0011-notices-open-job (B694). The bell and the Jobs page under one
// router, with the route's real search check; the API and the signed in person are fakes. What only a
// `job_added` row does is in job-added-notice.dom.test.tsx.
import {
  type ClientListedNotification,
  type JobsTableRow,
  type NotificationCategory,
  notificationCategories,
} from "@jovi/shared";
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
  badgeIn,
  button,
  canceledJob,
  detailsOf,
  dialog,
  failed,
  host,
  inDialog,
  job,
  linda,
  NOW,
  OWNER,
  ok,
  open,
  page,
  press,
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

const EXPORT = "0193b6a0-7c00-7000-8000-0000000000e1";
/** The kinds that are never about one job. Any other kind, also a new one, opens its job. */
const NO_JOB: NotificationCategory[] = [
  "week_closed",
  "evening_summary",
  "settle_up_day",
  "new_device_login",
  "export_ready",
];
const JOB_KINDS = notificationCategories.filter((kind) => !NO_JOB.includes(kind));

let omar: JobsTableRow;
let nextNotice = 0;
const urlOf = (row: JobsTableRow) => `/jobs?job=${row.id}`;
/** A `job_closed` notice of Omar's job in business A, not read yet. */
const notice = (parts: Partial<ClientListedNotification> = {}): ClientListedNotification => {
  nextNotice += 1;
  return {
    id: `0193b6a0-7c00-7000-8000-${String(nextNotice).padStart(12, "f")}`,
    businessId: A,
    category: "job_closed",
    jobId: omar.id,
    createdAt: NOW,
    readAt: null,
    businessName: "Rossi Locksmith",
    jobTitle: "Rekey",
    jobNumber: null,
    amountCents: null,
    exportId: null,
    addedJob: null,
    ...parts,
  };
};
/** Only a `job_added` notice says who added the job. */
const addedJobOf = (category: string) =>
  category === "job_added"
    ? { techName: "Dani Reyes", startsAt: NOW, customerHasOpenJob: false }
    : null;
const listNotices = (...items: ClientListedNotification[]) => {
  api.answers.listNotifications = () => ok({ items, nextCursor: null });
};
const notices = () => [...(dialog()?.querySelectorAll<HTMLElement>("li") ?? [])];
const linkIn = (row: Element | undefined) => row?.querySelector("a");
/** Where each row goes, from the top; null: the row is no link. */
const links = () => notices().map((row) => linkIn(row)?.getAttribute("href") ?? null);
const title = () => words(dialog()?.querySelector("h2"));

/** Opens the app at `/` and presses the bell. */
async function openBell() {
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
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });
  await open(<RouterProvider router={router} />);
  await press(button("Notifications"));
  return { url: () => router.state.location.href };
}

beforeEach(() => {
  setUp();
  omar = job();
  const other = linda();
  api.table = () => page([omar, other]);
  api.answers.getJobDetail = detailsOf([omar, other]);
  api.answers.readNotification = () => ok({ notification: {} });
});
afterEach(tearDown);

describe("the row", () => {
  it.each([...JOB_KINDS, "unknown" as const])(
    "Given a notice of each kind that is about a job, and one of a kind this app doesn't know, then its row is a link to `/jobs?job=<id>` of its job (%s)",
    async (category) => {
      listNotices(notice({ category, addedJob: addedJobOf(category) }));

      await openBell();

      expect(links()).toEqual([urlOf(omar)]);
    },
  );

  it("Given a `job_closed` row is pressed, then Jobs opens with that job's panel, the bell's panel closes and the notice is marked read", async () => {
    const closed = notice();
    listNotices(closed);
    const at = await openBell();

    await press(linkIn(notices()[0]));

    expect(at.url()).toBe(urlOf(omar));
    expect(title()).toBe("Omar Haddad");
    expect(button("Notifications")?.getAttribute("aria-expanded")).toBe("false");
    expect(sentTo("readNotification").map((one) => one.input.params)).toEqual([
      { notificationId: closed.id },
    ]);
  });

  it.each(["week_closed", "evening_summary", "new_device_login", "unknown"] as const)(
    "Given a notice with no `jobId`, then its row is no link (%s)",
    async (category) => {
      listNotices(notice({ category, jobId: null, jobTitle: null }));

      await openBell();

      expect(links()).toEqual([null]);
    },
  );

  // B809. Spec: agent-os/specs/2026-12-26-2340-settle-up-day-reminder
  it("Given a `settle_up_day` row on the web, when it shows, then it is a link to Money; for a business Money doesn't show, it is no link", async () => {
    const reminder = { category: "settle_up_day", jobId: null, jobTitle: null } as const;
    const actions = [...OWNER, "balance.view_all"];
    auth.businesses = { [A]: actions, [B]: actions };
    listNotices(notice(reminder), notice({ ...reminder, businessId: B }));

    await openBell();

    expect(links()).toEqual(["/money", null]);
  });

  it("Given an `export_ready` row, then it still has Download and is no link", async () => {
    const saved = { id: EXPORT, businessId: A, state: "ready", jobs: 2480 };
    const times = { createdAt: NOW, readyAt: NOW, expiresAt: "2026-12-29T18:00:00.000Z" };
    api.answers.getExport = () => ok({ export: { ...saved, ...times }, link: null });
    listNotices(
      notice({ category: "export_ready", jobId: null, jobTitle: null, exportId: EXPORT }),
    );

    await openBell();

    expect(inDialog("Download")).toBeDefined();
    expect(links()).toEqual([null]);
  });
});

describe("a job the person may not open", () => {
  it.each(["job_closed", "job_added"] as const)(
    "Given a notice whose `jobTitle` is null (the job is gone, or no longer theirs to see), then its row is no link (%s)",
    async (category) => {
      const parts = { category, addedJob: addedJobOf(category) };
      // The same notice with a title is the link: only the title makes the difference.
      listNotices(notice({ ...parts, jobTitle: null }), notice(parts));

      await openBell();

      expect(links()).toEqual([null, urlOf(omar)]);
    },
  );

  it.each(["not_found", "permission_denied"])(
    'Given the job is refused or gone after the list was read, when the row is pressed, then Jobs shows "This job didn\'t open" with Try again over the list (%s)',
    async (code) => {
      api.table = () => page([linda()]);
      api.answers.getJobDetail = () => failed(code);
      listNotices(notice());
      await openBell();

      await press(linkIn(notices()[0]));

      expect(dialog()).toBeNull();
      expect(words(host)).toContain("This job didn't open");
      expect(button("Try again")).toBeDefined();
      expect(words(host)).toContain("Linda Park");
    },
  );

  it("Given a `job_taken` notice whose job is canceled now, when it is pressed, then the job's panel shows it as canceled", async () => {
    const canceled = canceledJob();
    api.table = () => page([canceled]);
    api.answers.getJobDetail = detailsOf([canceled]);
    listNotices(notice({ category: "job_taken", jobId: canceled.id }));
    await openBell();

    await press(linkIn(notices()[0]));

    expect(title()).toBe("Tom Becker");
    expect(badgeIn(dialog()).words).toBe("Canceled");
  });
});

describe("permissions", () => {
  // B708 opens it: agent-os/specs/2026-12-26-0800-other-business-notices, first line. Before, it was no link.
  it("Given a notice of B about a job, then its row is a link to `/jobs?job=<id>&business=<B>`", async () => {
    auth.businesses = { [A]: OWNER, [B]: OWNER };
    // The same notice of A names no business: Jobs shows A.
    listNotices(notice({ businessId: B }), notice());

    await openBell();

    expect(links()).toEqual([`${urlOf(omar)}&business=${B}`, urlOf(omar)]);
  });

  it("Given a person who sees every job in A and only takes jobs in B, then a `job_offer` of A is a link and one of B is not", async () => {
    auth.businesses = { [A]: OWNER, [B]: ["job.accept"] };
    listNotices(
      notice({ category: "job_offer" }),
      notice({ category: "job_offer", businessId: B, jobId: linda().id }),
    );

    await openBell();

    expect(links()).toEqual([urlOf(omar), null]);
  });
});
