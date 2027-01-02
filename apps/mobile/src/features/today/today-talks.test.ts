// Spec: agent-os/specs/2026-12-27-1335-today-talks (B864). The real screen and the real reads of pay run
// on the stand-in; the other parts of Today have their own tests.
import { getOwnWeek, type ScheduleJob } from "@jovi/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  bad,
  fakeRoutes,
  good,
  leave,
  never,
  open,
  phoneIn,
  seen,
  start,
} from "../../../test/screen.fake";
import { TodayScreen } from "./screens/TodayScreen";

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const TECH = ["job.accept", "job.update_status", "balance.view_own"];
type Day = { next: { title: string } | null; empty: string | null; isQuiet: boolean };
const reads = vi.hoisted(() => ({
  boards: [] as { businessId: string; state: string; board: unknown; refetch: () => void }[],
  offers: 0 as number | undefined,
  days: [] as string[],
}));

vi.mock("react", async () => (await import("../../../test/screen.fake")).react());
vi.mock("react-native", async () => (await import("../../../test/screen.fake")).reactNative());
vi.mock("@jovi/ui", async () => (await import("../../../test/screen.fake")).ui());
vi.mock("@tanstack/react-query", async () =>
  (await import("../../../test/screen.fake")).reactQuery(),
);
vi.mock("expo-router", async () => (await import("../../../test/screen.fake")).expoRouter());
vi.mock("../auth", async () => (await import("../../../test/screen.fake")).auth());
vi.mock("../shell", async () => ({
  ...(await (await import("../../../test/screen.fake")).shell()),
  TabScreen: ({ title, titleAction, children }: Record<string, unknown>) => [
    title,
    titleAction,
    children,
  ],
  BusinessesLeftOutNotice: () => null,
  useBusinessNames: () => undefined,
}));
vi.mock("../me", async () => vi.importActual<object>("../me/hooks/use-my-name"));
vi.mock("../insights", async () => vi.importActual<object>("../insights/hooks/use-earned-today"));
vi.mock("../new-job", () => ({ UnfinishedJobs: () => null }));
vi.mock("../appearance", () => ({ useDayOnPage: () => undefined }));
vi.mock("../board", () => ({
  boardBusinesses: () => reads.boards.map(({ businessId }) => businessId),
  useBoards: () => reads.boards,
  useMayShowGetStarted: () => false,
  BusinessBoard: () => null,
  GetStartedCard: () => null,
}));
vi.mock("../do-now", () => ({ DoNowDialog: () => null, nowJob: () => null }));
vi.mock("../set-up", () => ({ StartBusinessCard: () => null }));
vi.mock("../opening", () => ({ useDayIsReady: () => undefined }));
vi.mock("../notifications", () => ({
  NotificationsBell: () => null,
  useAskAfterJoining: () => undefined,
}));
vi.mock("../my-schedule", () => ({ hasScheduleRow: () => true, MyScheduleLink: () => null }));
vi.mock("../team", () => ({
  JoinTeamCard: () => null,
  PendingJoin: () => null,
  usePendingJoin: () => ({ isOpen: false }),
}));
// The rules of the day are the real ones; the next job's card has its own tests.
vi.mock("../tech-job", async () => {
  const { techToday } = await vi.importActual<{ techToday: (day: unknown) => Day }>(
    "../tech-job/tech-today",
  );
  const schedule = () => ({
    businesses: [{ id: A, name: "Key Pro", timeZone: "America/Chicago", today: "2026-12-22" }],
    jobs: reads.days.map(
      (day, index): ScheduleJob => ({
        id: `job-${index}`,
        businessId: A,
        status: "accepted",
        urgent: false,
        jobType: { name: "Lockout", icon: "key" },
        address: "12 Oak St",
        start: `${day}T23:00:00.000Z`,
        scheduledAt: `${day}T23:00:00.000Z`,
        minutes: 60,
        day,
      }),
    ),
  });
  return {
    acceptsJobs: () => true,
    jobRoute: () => null,
    LaterJobs: () => null,
    OfferCards: () => null,
    OutboxBar: () => null,
    TakingJobs: () => null,
    NextJob: ({ day }: { day: Day }) => (day.next ? `Next: ${day.next.title}` : day.empty),
    useTechDay: () => ({
      day: techToday({
        now: new Date(),
        schedule: schedule(),
        earlier: [],
        saved: [],
        works: new Map(),
        businesses: { [A]: TECH } as never,
      }),
      schedule: schedule(),
      earlier: [],
      problem: null,
      refetch: () => undefined,
    }),
    useTodayOffers: () => ({
      count: reads.offers,
      cards: [],
      problem: null,
      refetch: () => undefined,
    }),
  };
});

const DAYS = ["21", "22", "23", "24", "25", "26", "27"].map((day) => `2026-12-${day}`);
const paid = (jobTypeName: string, earningsCents: number, closedAt: string) => ({
  jobId: jobTypeName,
  jobTypeName,
  earningsCents,
  closedAt,
});
const week = {
  timeZone: "America/Chicago",
  days: DAYS.map((day) => ({
    day,
    earningsCents: day === "2026-12-22" ? 13650 : 0,
    jobs:
      day === "2026-12-22"
        ? [
            paid("Rekey", 9100, "2026-12-22T20:14:00.000Z"),
            paid("Lockout", 4550, "2026-12-22T17:40:00.000Z"),
          ]
        : [],
  })),
};
const QUIET = "Nothing waiting right now";
const EMPTY = "Your next job shows here";
const api = (parts: Record<string, () => unknown> = {}) =>
  fakeRoutes({
    getMyLogin: () => good({ name: "Mike Reyes" }),
    [getOwnWeek.id]: () => good(week),
    ...parts,
  });

beforeEach(async () => {
  // 3 PM in Chicago.
  await start("2026-12-22T21:00:00.000Z");
  phoneIn("America/Chicago");
  seen.businesses = { [A]: TECH };
  seen.offline = false;
  Object.assign(reads, { boards: [], offers: 0, days: [] });
});
afterEach(async () => {
  await leave();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("Today says hello", () => {
  it("Given Mike's name is read, when Today opens at 3 PM, then its title says so; with no name only the first word", async () => {
    api();
    const page = await open(TodayScreen);
    expect(page.words()).toContain("Afternoon, Mike");
    await leave();

    await start("2026-12-22T21:00:00.000Z");
    phoneIn("America/Chicago");
    seen.businesses = { [A]: TECH };
    api({ getMyLogin: () => bad("internal_error", 500) });
    const nameless = await open(TodayScreen);
    expect(nameless.words()).toContain("Afternoon");
  });
});

describe("what a tech did today", () => {
  it("Given two jobs closed today, then each shows with its time and pay, the last one first", async () => {
    api();

    const words = (await open(TodayScreen)).words();
    const list = words.slice(words.indexOf("Done today"));

    expect(list).toEqual(
      expect.arrayContaining(["Rekey", "Closed 2:14 PM", "$91.00", "Lockout", "$45.50"]),
    );
    expect(list.indexOf("Rekey")).toBeLessThan(list.indexOf("Lockout"));
  });
});

describe("a tech with nothing left today", () => {
  it("Given two jobs closed and none left, then what they earned shows in place of the empty next job, and never that the day is over", async () => {
    api();

    const page = await open(TodayScreen);

    expect(page.words()).toEqual(
      expect.arrayContaining([QUIET, "You earned today", "$136.50", "2 jobs closed so far"]),
    );
    expect(page.words()).not.toContain(EMPTY);
    expect(page.text()).not.toMatch(/tomorrow|day's done|good night/i);
  });

  it("Given midnight has just passed, then the day starts at $0.00", async () => {
    vi.setSystemTime(new Date("2026-12-23T06:01:00.000Z"));
    api();

    const page = await open(TodayScreen);

    expect(page.words()).toEqual(
      expect.arrayContaining(["Hi, Mike", "$0.00", "No jobs closed yet today"]),
    );
  });

  it("Given a job tomorrow, then it stays under what they earned", async () => {
    reads.days = ["2026-12-23"];
    api();

    const words = (await open(TodayScreen)).words();

    expect(words.indexOf(QUIET)).toBeGreaterThan(-1);
    expect(words.indexOf("Next: Lockout")).toBeGreaterThan(words.indexOf(QUIET));
  });

  it("Given a job still to do today, or an offer that waits, then nothing says it is quiet, and what is done shows with its sum", async () => {
    api();
    reads.days = ["2026-12-22"];
    const busy = (await open(TodayScreen)).words();
    expect(busy).not.toContain(QUIET);
    expect(busy).toEqual(expect.arrayContaining(["Next: Lockout", "Done today", "$136.50"]));

    reads.days = [];
    reads.offers = 1;
    const offered = (await open(TodayScreen)).words();
    expect(offered).not.toContain(QUIET);
    expect(offered).toContain("Done today");
  });

  it("Given what they earned is still on its way, then the gray shape shows and not the empty next job", async () => {
    api({ [getOwnWeek.id]: () => never() });

    const page = await open(TodayScreen);

    expect(page.words()).not.toContain(EMPTY);
    expect(page.parts("LoadingRows")).toHaveLength(1);
  });

  it("Given a person with a board, or one who may not see their pay, then Today is as before and their pay is not asked", async () => {
    const routes = api();
    seen.businesses = { [A]: ["job.accept", "job.update_status"] };
    const words = (await open(TodayScreen)).words();
    expect(words).toContain(EMPTY);
    expect(words).not.toContain(QUIET);
    expect(words).not.toContain("Done today");

    seen.businesses = { [A]: [...TECH, "job.view_all"] };
    reads.boards = [
      { businessId: A, state: "loading", board: undefined, refetch: () => undefined },
    ];
    expect((await open(TodayScreen)).words()).not.toContain(QUIET);
    expect(routes.asked(getOwnWeek.id)).toHaveLength(0);
  });

  it("Given the week can't be read, then the empty next job shows as before", async () => {
    api({ [getOwnWeek.id]: () => bad("not_found", 404) });

    const words = (await open(TodayScreen)).words();

    expect(words).toContain(EMPTY);
    expect(words).not.toContain(QUIET);
  });
});
