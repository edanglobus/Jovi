// Spec: agent-os/specs/2026-12-27-0200-phone-getting-around (B821): Today while it loads, and one Try again
// when more than one part can't load. The real screen, board and notes run on the stand-in.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { leave, type Node, open, type Page, seen, start } from "../../../test/screen.fake";
import { TodayScreen } from "./screens/TodayScreen";

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const LOADING = "Loading today's jobs…";
const NOTE = "Some of today didn't load.";

/** What each read of Today says; a test changes it. */
const reads = vi.hoisted(() => ({
  boards: [] as { businessId: string; state: string; board: unknown; refetch: () => void }[],
  offers: {} as Record<string, unknown>,
  tech: {} as Record<string, unknown>,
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
  BusinessesLeftOutNotice: () => null,
  useBusinessNames: () => undefined,
}));
vi.mock("../new-job", () => ({ UnfinishedJobs: () => null }));
vi.mock("../appearance", () => ({ useDayOnPage: () => undefined }));
vi.mock("../board", async () => ({
  ...(await vi.importActual<object>("../board/components/BusinessBoard")),
  boardBusinesses: () => reads.boards.map(({ businessId }) => businessId),
  useBoards: () => reads.boards,
  useMayShowGetStarted: () => false,
  GetStartedCard: () => null,
}));
vi.mock("../board/components/BoardJobActions", () => ({ BoardJobActions: () => null }));
vi.mock("../do-now", () => ({ DoNowButton: () => null, DoNowDialog: () => null }));
vi.mock("../set-up", () => ({ StartBusinessCard: () => null }));
vi.mock("../opening", () => ({ useDayIsReady: () => undefined }));
vi.mock("../notifications", () => ({
  NotificationsBell: () => null,
  useAskAfterJoining: () => undefined,
}));
vi.mock("../my-schedule", () => ({
  hasScheduleRow: () => true,
  MyScheduleLink: () => "My schedule",
}));
vi.mock("../me", () => ({ useMyName: () => undefined }));
vi.mock("../insights", () => ({ useEarnedToday: () => null }));
vi.mock("../team", () => ({
  JoinTeamCard: () => null,
  PendingJoin: () => null,
  usePendingJoin: () => ({ isOpen: false }),
}));
vi.mock("../map-apps", () => ({ openDirections: () => undefined }));
vi.mock("../tech-job/hooks/use-job-work", () => ({ useJobWork: () => ({}) }));
vi.mock("../tech-job/components/JobActions", () => ({ jobNotes: () => [] }));
vi.mock("../tech-job/components/LocationViews", () => ({}));
vi.mock("../tech-job", async () => ({
  ...(await vi.importActual<object>("../tech-job/components/OfferCards")),
  ...(await vi.importActual<object>("../tech-job/components/NextJobCard")),
  acceptsJobs: () => true,
  jobRoute: () => null,
  LaterJobs: () => null,
  OutboxBar: () => null,
  TakingJobs: () => "You are taking jobs",
  useTechDay: () => reads.tech,
  useTodayOffers: () => reads.offers,
}));

const board = (state: string) => ({
  businessId: A,
  state,
  board: undefined,
  refetch: vi.fn(),
});
const offers = (text?: string) => ({
  count: text ? undefined : 0,
  cards: [],
  line: null,
  problem: text ? { text, action: "Try again" } : null,
  refetch: vi.fn(),
});
const tech = (title?: string) => ({
  day: undefined,
  schedule: undefined,
  earlier: undefined,
  problem: title ? { title, action: "Try again" } : null,
  refetch: vi.fn(),
});
/** What a screen reader stops at, for the parts read as one. */
const readAsOne = (all: Exclude<Node, string>[]) =>
  all.filter(({ props }) => props.accessible).map(({ props }) => props["aria-label"]);
const retries = (page: Page) =>
  page.parts("Button").filter(({ label, children }) => (label ?? children) === "Try again").length;

const OWNER_WHO_WORKS = ["job.view_all", "team.manage", "job.accept", "job.update_status"];
const TECH = ["job.accept", "job.update_status"];

beforeEach(async () => {
  await start("2026-12-22T15:00:00.000Z");
  seen.businesses = { [A]: TECH };
  seen.offline = false;
  reads.boards = [];
  reads.offers = offers();
  reads.tech = tech();
});
afterEach(async () => {
  await leave();
  vi.useRealTimers();
});

describe("Today while it loads", () => {
  it("Given a board not read yet, then Today's jobs and Your techs show with gray rows, and a screen reader hears one line", async () => {
    seen.businesses = { [A]: OWNER_WHO_WORKS };
    reads.boards = [board("loading")];

    const page = await open(TodayScreen);

    expect(page.words()).toEqual(expect.arrayContaining(["Today's jobs", "Your techs"]));
    expect(page.parts("LoadingRows")).toHaveLength(2);
    expect(readAsOne(page.all())).toEqual([LOADING]);
    expect(page.canPress("Try again")).toBe(false);
  });

  it("Given a tech's day not read yet, then Next job shows with gray rows and is read as one line", async () => {
    const page = await open(TodayScreen);

    expect(page.words()).toContain("Next job");
    expect(page.parts("LoadingRows")).toHaveLength(1);
    expect(readAsOne(page.all())).toEqual(["Loading your jobs…"]);
  });
});

describe("parts of Today that can't load", () => {
  it("Given one part that can't load, then it says so in its own place with one Try again", async () => {
    const failed = offers("We couldn't load your job offers.");
    reads.offers = failed;

    const page = await open(TodayScreen);
    const words = page.words();
    const count = retries(page);
    await page.press("Try again");

    expect(words).toContain("We couldn't load your job offers.");
    expect(words).not.toContain(NOTE);
    expect(count).toBe(1);
    expect(failed.refetch).toHaveBeenCalledTimes(1);
  });

  it("Given two parts that can't load, then one note says so with one Try again, and what did load still shows", async () => {
    reads.offers = offers("We couldn't load your job offers.");
    reads.tech = tech("We couldn't load your jobs.");

    const page = await open(TodayScreen);
    const words = page.words();

    expect(words).toContain(NOTE);
    expect(words).not.toContain("We couldn't load your job offers.");
    expect(words).not.toContain("We couldn't load your jobs.");
    expect(retries(page)).toBe(1);
    expect(words).toContain("My schedule");
  });

  it("Given that note, when Try again is pressed, then every part that failed is asked again, and no other", async () => {
    seen.businesses = { [A]: OWNER_WHO_WORKS };
    const failed = board("failed");
    const jobs = tech("We couldn't load your jobs.");
    const fine = offers();
    reads.boards = [failed];
    reads.tech = jobs;
    reads.offers = fine;

    const page = await open(TodayScreen);
    const count = retries(page);
    await page.press("Try again");

    expect(count).toBe(1);
    expect(failed.refetch).toHaveBeenCalledTimes(1);
    expect(jobs.refetch).toHaveBeenCalledTimes(1);
    expect(fine.refetch).not.toHaveBeenCalled();
  });

  it("Given no connection, then that note says so", async () => {
    seen.offline = true;
    reads.offers = offers("No connection. Offers show when you're back online.");
    reads.tech = tech("You're offline");

    const page = await open(TodayScreen);

    expect(page.words()).toContain(
      "No connection. We'll show today's jobs when you're back online.",
    );
    expect(page.words()).not.toContain(NOTE);
  });
});
