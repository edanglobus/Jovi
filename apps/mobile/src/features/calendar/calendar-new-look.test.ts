// Spec: agent-os/specs/2026-12-28-1400-servlex-look, "Calendar on the phone" (B909): the real page over a fake API, in
// both looks. What it says: day-grid.test.ts.
import type { CalendarJob } from "@jovi/shared";
import type { DayGridProps } from "@jovi/ui";
import { jsx } from "react/jsx-runtime";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  backToFront,
  bad,
  fakeRoutes,
  good,
  leave,
  never,
  open,
  type Page,
  seen,
  start,
} from "../../../test/screen.fake";
import { A, DANI, job, kevin, NOW, OWNER, omar, TODAY, todaysJobs, week } from "./fake-week";
import { CalendarScreen } from "./screens/CalendarScreen";

const look = vi.hoisted(() => ({ isNew: true }));
vi.mock("../appearance", () => ({ useIsNewLook: () => look.isNew }));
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
vi.mock("../auth", async () => (await import("../../../test/screen.fake")).auth());
vi.mock("../brand", async () => (await import("../../../test/screen.fake")).brand());
vi.mock("../shell", async () => ({
  ...(await (await import("../../../test/screen.fake")).shell()),
  useBusinessNames: () => ({}),
}));
let timeOff: { userId: string; firstDay: string; lastDay: string }[] = [];
vi.mock("../team", () => ({ useTimeOff: () => ({ timeOff }) }));
vi.mock("../who-takes-it", () => ({ whoTakesItRoute: () => null }));

let jobs = todaysJobs;
let api: ReturnType<typeof fakeRoutes>;
beforeEach(async () => {
  await start(NOW.toISOString());
  look.isNew = true;
  jobs = todaysJobs;
  seen.businesses = { [A]: OWNER };
  api = fakeRoutes({ getCalendar: () => good(week(jobs, { from: TODAY })) });
});
afterEach(leave);

const openPage = () =>
  open(() => jsx(CalendarScreen, { jobRouteFor: (one: CalendarJob) => `/job/${one.id}` as never }));
const grid = (page: Page) => page.parts("DayGrid")[0] as unknown as DayGridProps | undefined;

it("Given the new look, then the page says Today and has a column for each tech, with no chips and no list", async () => {
  const page = await openPage();
  expect(page.words()).toContain("5 jobs, 1 needs a tech");
  expect(grid(page)?.columns.map(({ name }) => name)).toEqual([
    "No tech",
    "Dani",
    "Mike",
    "Carlos",
  ]);
  expect(page.parts("FilterChips")).toEqual([]);
});

it("Given a job or an empty place is pressed, then the job opens, or New job on that hour with the tech", async () => {
  const page = await openPage();
  const [none, dani] = grid(page)?.columns ?? [];
  none?.jobs[0]?.onPress?.();
  expect(seen.router.push).toHaveBeenLastCalledWith(`/job/${kevin.id}`);
  dani?.onPressAt?.(8 * 60 + 460);
  expect(seen.router.push).toHaveBeenLastCalledWith({
    pathname: "/new-job",
    params: {
      businessId: A,
      scheduledAt: "2026-12-22T20:30:00.000Z",
      techId: DANI,
      techName: "Dani",
    },
  });
});

it("Given another day is pressed, then its jobs show from the same read; a free one has a van, no hours and New job on that day", async () => {
  jobs = [omar, job("d1", { start: "2026-12-23T16:00:00.000Z", customerName: "Ben Ross" })];
  const page = await openPage();
  const asked = api.asked("getCalendar").length;
  await page.press("Wednesday, December 23, 1 job");
  expect(page.words()).toContain("December 23, 1 job");
  expect(grid(page)?.columns.flatMap((one) => one.jobs.map(({ title }) => title))).toEqual(["Ben"]);
  await page.press("Thursday, December 24, no jobs");
  expect(grid(page)).toBeUndefined();
  expect(page.parts("ThingCard")).toMatchObject([
    {
      thing: "van",
      title: "A free day",
      body: "Dani, Mike and Carlos have no jobs. Add one and it shows here.",
    },
  ]);
  await page.press("New job");
  expect(seen.router.push).toHaveBeenLastCalledWith({
    pathname: "/new-job",
    params: { businessId: A, scheduledAt: "2026-12-24T14:00:00.000Z" },
  });
  expect(api.asked("getCalendar")).toHaveLength(asked);
});

it("Given a free day with techs who are off, then only who works is named, and nobody when all are off", async () => {
  const off = (userId: string) => ({ userId, firstDay: "2026-12-24", lastDay: "2026-12-24" });
  timeOff = [off(DANI)];
  const page = await openPage();
  await page.press("Thursday, December 24, no jobs");
  expect(page.parts("ThingCard")).toMatchObject([
    { body: "Mike and Carlos have no jobs. Add one and it shows here." },
  ]);
  timeOff = [];
});

it("Given the read is refused or fails, then there are no hours and the page says why", async () => {
  api.routes.getCalendar = () => bad("service_unavailable");
  const page = await openPage();
  expect(grid(page)).toBeUndefined();
  expect(page.words()).toContain("You're offline");
  expect(page.canPress("Try again")).toBe(true);
  await leave();
  api.routes.getCalendar = () => bad("internal_error", 500);
  const failed = await openPage();
  expect(grid(failed)).toBeUndefined();
  expect(failed.parts("NotLoaded")).toMatchObject([{ title: "The calendar" }]);
  await leave();
  api.routes.getCalendar = () => bad("permission_denied", 403);
  const refused = await openPage();
  expect(grid(refused)).toBeUndefined();
  expect(refused.words()).toContain("No access to the calendar");
});

it("Given the read waits, then there are no hours and the page says it loads", async () => {
  api.routes.getCalendar = never;
  const page = await openPage();
  expect(grid(page)).toBeUndefined();
  expect(page.words()).toContain("Loading the calendar…");
});

it("Given a read after the first one fails, then the hours stay and the page says they are from before", async () => {
  const old = await openPage();
  api.routes.getCalendar = () => bad("internal_error", 500);
  await backToFront("app");
  expect(grid(old)).toBeDefined();
  expect(old.words()).toContain("Couldn't refresh. You're seeing the calendar from before.");
});

it("Given Add a job under the hours, then New job opens with no place pressed", async () => {
  const page = await openPage();
  await page.press("Add a job");
  expect(seen.router.push).toHaveBeenLastCalledWith(
    expect.objectContaining({ pathname: "/new-job" }),
  );
});

it("Given the new look is off, then it is today's page: the weekday, the techs' lines and the list", async () => {
  look.isNew = false;
  const page = await openPage();
  expect(grid(page)).toBeUndefined();
  expect(page.words()).toContain("Tuesday");
  expect(page.words()).toContain("December 22, 5 jobs");
  expect(page.words()).toContain("Omar Haddad");
});
