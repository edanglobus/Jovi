// Spec: agent-os/specs/2026-12-24-0925-owner-notices-open-job (B584), "Owner job when the notice is old": the job
// may be done, canceled or still with no tech. The real page and its real share sheet.
import type { JobStatus, PermissionKey } from "@jovi/shared";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  backToFront,
  bad,
  fakeRoutes,
  good,
  leave,
  never,
  open,
  seen,
  settle,
  start,
} from "../../../test/screen.fake";
import { OwnerJobScreen } from "./screens/OwnerJobScreen";

const alert = vi.hoisted(() => vi.fn());
vi.mock("react", async () => (await import("../../../test/screen.fake")).react());
vi.mock("react-native", async () => ({
  ...(await import("../../../test/screen.fake")).reactNative(),
  Alert: { alert },
}));
vi.mock("react-native-safe-area-context", async () =>
  (await import("../../../test/screen.fake")).safeArea(),
);
vi.mock("@tanstack/react-query", async () =>
  (await import("../../../test/screen.fake")).reactQuery(),
);
vi.mock("@jovi/ui", async () => (await import("../../../test/screen.fake")).ui());
vi.mock("expo-router", async () => (await import("../../../test/screen.fake")).expoRouter());
vi.mock("../auth", async () => (await import("../../../test/screen.fake")).auth());
vi.mock("../shell", async () => (await import("../../../test/screen.fake")).shell());
vi.mock("../appearance", () => ({ useIsNewLook: () => false }));
vi.mock("../brand", () => ({ ThingCard: "ThingCard" }));
vi.mock("../estimates", () => ({ EstimateCard: "EstimateCard" }));
vi.mock("../invoices", () => ({ InvoiceCard: "InvoiceCard" }));

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
const DANI = "0193b6a0-7c00-7000-8000-0000000000d1";
const OWNER: PermissionKey[] = ["job.view_all", "job.assign", "job.create", "team.manage"];
const PAST_JOB = { pathname: "/past-job/[jobId]", params: { jobId: JOB, businessId: A } };

let api: ReturnType<typeof fakeRoutes>;
/** The API refuses the share of a closed job. */
const jobIs = (status: JobStatus, techId: string | null = null) => {
  const isClosed = status === "done" || status === "canceled";
  api.routes.getJobDetail = () => good({ job: { ...job, status, techId } });
  api.routes.previewJobPercent = () =>
    isClosed ? bad("illegal_status_change", 409) : good({ preview });
};
const readAgain = async () => {
  await (seen.client as { invalidateQueries(): Promise<void> }).invalidateQueries();
  await settle();
};
const openPage = () => open(() => OwnerJobScreen({ businessId: A, jobId: JOB }));

const job = {
  id: JOB,
  businessId: A,
  number: 1042,
  jobType: { name: "Lockout", icon: "lock" },
  scheduledAt: "2026-12-24T15:00:00.000Z",
  createdAt: "2026-12-24T14:00:00.000Z",
  techName: null,
  openOffers: [],
  quotedPriceCents: null,
  jobPercent: null,
  customer: null,
  customFieldList: [],
  timeline: [],
  givenBack: null,
};
const preview = {
  jobId: JOB,
  jobPercent: null,
  followPercent: 35,
  techName: null,
  openOffers: [],
  percent: 35,
  quotedPriceCents: null,
  partsCents: 0,
  split: null,
};

beforeEach(async () => {
  await start("2026-12-24T16:00:00.000Z");
  alert.mockReset();
  seen.businesses = { [A]: OWNER };
  api = fakeRoutes({ getBusinessTimeZone: () => good({ timeZone: "America/Chicago" }) });
  jobIs("new");
});
afterEach(async () => {
  await leave();
  vi.useRealTimers();
});

it.each([
  ["refused", () => bad("illegal_status_change", 409)],
  ["still loading", never],
])(
  "Given a job that is done, when Owner job opens, then Past job of the same job and business takes its place, also when the tech share read is refused (%s)",
  async (_name, share) => {
    jobIs("done", DANI);
    api.routes.previewJobPercent = share;

    const page = await openPage();

    expect(page.redirect()).toEqual(PAST_JOB);
    expect(page.words()).toEqual([]);
  },
);

it('Given a job that is canceled, when Owner job opens, then it says "This job was canceled" and has no Try again', async () => {
  jobIs("canceled");

  const page = await openPage();

  expect(page.words()).toContain("This job was canceled");
  expect(page.canPress("Try again")).toBe(false);
  expect(page.canPress("Assign")).toBe(false);
  expect(page.redirect()).toBeUndefined();
});

it("Given an owner on Owner job who closes the job, when they come back from the close page, then Past job of that job is there", async () => {
  jobIs("arrived", DANI);
  const page = await openPage();
  const before = page.redirect();
  jobIs("done", DANI);

  await readAgain();
  await backToFront("screen");

  expect(before).toBeUndefined();
  expect(page.redirect()).toEqual(PAST_JOB);
});

it("Given the Tech share sheet is open on a job that is done by now, when Save share is refused, then it goes back with its words and Past job does not open", async () => {
  jobIs("arrived", DANI);
  api.routes.setJobPercent = () => bad("illegal_status_change", 409);
  const page = await openPage();
  await page.press("Tech share");
  const custom = page.parts("ShareChoices")[0]?.onPick as (choice: string) => void;
  custom("custom");
  await settle();
  jobIs("done", DANI);
  await readAgain();
  const underSheet = page.redirect();

  await page.press("Save share");

  expect(underSheet).toBeUndefined();
  expect(alert).toHaveBeenCalledWith(
    "This job closed. A closed job keeps the split it closed with.",
  );
  expect(seen.router.back).toHaveBeenCalledTimes(1);
  expect(page.redirect()).toBeUndefined();
});

it.each(["new", "offered"] as const)(
  'Given an open job that waits for a tech, when Owner job shows, then Assign opens "Who should take it?" for that job and business (%s)',
  async (status) => {
    jobIs(status);
    const page = await openPage();

    await page.press("Assign");

    expect(seen.router.push.mock.calls).toEqual([
      [{ pathname: "/who-takes-it/[jobId]", params: { jobId: JOB, businessId: A } }],
    ]);
  },
);

// Holds before B584 too: a guard.
it.each(["accepted", "on_the_way", "arrived"] as const)(
  "Given a job a tech has, when Owner job shows, then there is no Assign (%s)",
  async (status) => {
    jobIs(status, DANI);

    const page = await openPage();

    expect(page.words()).toContain("Lockout");
    expect(page.canPress("Assign")).toBe(false);
  },
);

// Holds before B584 too: a guard.
it("Given someone without `job.assign`, when Owner job shows a job that waits for a tech, then there is no Assign", async () => {
  seen.businesses = { [A]: ["job.view_all", "team.manage"] };

  const page = await openPage();

  expect(page.words()).toContain("Lockout");
  expect(page.canPress("Assign")).toBe(false);
});
