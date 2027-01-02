// Spec: agent-os/specs/2026-12-25-2235-backgrounds-dark-mode (Background, B676): what Today tells the street.
// The real screen runs on the stand-in; the street and the count have their own tests.
import type { Board } from "@jovi/shared";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { leave, open, phoneIn, seen, start } from "../../../test/screen.fake";
import { TodayScreen } from "./screens/TodayScreen";

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const today = vi.hoisted(() => ({
  useDayOnPage: vi.fn(),
  mayShowGetStarted: false,
  boardState: "ready",
  offersProblem: null as string | null,
}));

vi.mock("react", async () => (await import("../../../test/screen.fake")).react());
vi.mock("react-native", async () => (await import("../../../test/screen.fake")).reactNative());
vi.mock("@jovi/ui", async () => (await import("../../../test/screen.fake")).ui());
vi.mock("../auth", async () => (await import("../../../test/screen.fake")).auth());
vi.mock("../shell", () => ({
  TabScreen: () => null,
  BusinessesLeftOutNotice: () => null,
  useBusinessNames: () => undefined,
}));
vi.mock("../new-job", () => ({ UnfinishedJobs: () => null }));
vi.mock("../appearance", () => ({ useDayOnPage: today.useDayOnPage }));
vi.mock("../board", () => {
  const board = {
    day: "2026-12-22",
    openNow: [],
    today: [{}],
    closed: [{}, {}],
    needsYou: [],
    totals: { jobs: 3, bookedCents: 0 },
  } as unknown as Board;
  return {
    boardBusinesses: (businesses: object) => Object.keys(businesses),
    useBoards: (ids: string[]) =>
      ids.map((businessId) => ({ businessId, board, state: today.boardState })),
    useMayShowGetStarted: () => today.mayShowGetStarted,
    BusinessBoard: () => null,
    GetStartedCard: () => null,
  };
});
vi.mock("../opening", () => ({ useDayIsReady: () => undefined }));
vi.mock("../notifications", () => ({
  NotificationsBell: () => null,
  useAskAfterJoining: () => undefined,
}));
vi.mock("../my-schedule", () => ({ hasScheduleRow: () => false, MyScheduleLink: () => null }));
vi.mock("../me", () => ({ useMyName: () => undefined }));
vi.mock("../insights", () => ({ useEarnedToday: () => null }));
vi.mock("../team", () => ({
  JoinTeamCard: () => null,
  PendingJoin: () => null,
  usePendingJoin: () => ({ isOpen: false }),
}));
vi.mock("../thanks", () => ({ MyThanks: () => null }));
vi.mock("../set-up", () => ({ StartBusinessCard: () => null }));
vi.mock("../tech-job", () => ({
  acceptsJobs: () => false,
  useTechDay: () => ({ problem: null }),
  useTodayOffers: () => ({ count: 0, problem: today.offersProblem }),
  OutboxBar: () => null,
  jobRoute: () => null,
}));

const told = async () => {
  await open(TodayScreen);
  return today.useDayOnPage.mock.lastCall?.[0];
};

beforeEach(async () => {
  await start("2026-12-22T23:30:00.000Z");
  phoneIn("America/Chicago");
  seen.businesses = { [A]: ["job.view_all"] } as typeof seen.businesses;
  Object.assign(today, { mayShowGetStarted: false, boardState: "ready", offersProblem: null });
});
afterEach(async () => {
  await leave();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it("Given a day with one job left, when Today opens, then the picture behind the tabs is told the day's jobs", async () => {
  expect(await told()).toMatchObject({ jobs: { toDo: 1, closed: 2 }, hasMascot: false });
});

it("Given Get started shows or may soon, then the picture is told he is already there", async () => {
  today.mayShowGetStarted = true;

  expect(await told()).toMatchObject({ hasMascot: true });
});

it.each([
  ["the board", { boardState: "failed" }],
  ["the board offline", { boardState: "offline" }],
  ["the offers", { offersProblem: "failed" }],
])("Given %s could not be read, then the jobs are not known", async (_name, broken) => {
  Object.assign(today, broken);

  expect(await told()).toMatchObject({ jobs: null });
});
