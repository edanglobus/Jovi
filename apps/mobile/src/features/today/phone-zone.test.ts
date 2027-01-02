// Spec: agent-os/specs/2026-12-26-1010-time-zone-after-trip (B706): the day under Today's title follows
// the phone. The real screen runs on the stand-in; its parts have their own tests.
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { backToFront, leave, open, phoneIn, seen, start } from "../../../test/screen.fake";
import { TodayScreen } from "./screens/TodayScreen";

vi.mock("react", async () => (await import("../../../test/screen.fake")).react());
vi.mock("react-native", async () => (await import("../../../test/screen.fake")).reactNative());
vi.mock("@jovi/ui", async () => (await import("../../../test/screen.fake")).ui());
vi.mock("../auth", async () => (await import("../../../test/screen.fake")).auth());
vi.mock("../shell", () => ({
  TabScreen: ({ subtitle }: { subtitle: string }) => subtitle,
  BusinessesLeftOutNotice: () => null,
  useBusinessNames: () => undefined,
}));
// The real `useBoards` hears when the app comes to the front, which draws Today again.
vi.mock("../new-job", () => ({ UnfinishedJobs: () => null }));
vi.mock("../appearance", () => ({ useDayOnPage: () => undefined }));
vi.mock("../board", () => ({
  boardBusinesses: () => [],
  useBoards: () => [],
  useMayShowGetStarted: () => false,
}));
vi.mock("../opening", () => ({ useDayIsReady: () => undefined }));
vi.mock("../notifications", () => ({
  NotificationsBell: () => null,
  useAskAfterJoining: () => undefined,
}));
vi.mock("../my-schedule", () => ({ hasScheduleRow: () => false }));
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
  useTodayOffers: () => ({ count: 0, problem: null }),
}));

beforeEach(async () => {
  // 12:30 AM on Tuesday in Chicago, still Monday in Denver.
  await start("2026-12-22T06:30:00.000Z");
  phoneIn("America/Chicago");
  seen.businesses = {};
});
afterEach(async () => {
  await leave();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it("Given Today is open, when the phone moves to another time zone and the app comes to the front, then the day under the title is the new zone's", async () => {
  const page = await open(TodayScreen);
  const before = page.text();

  phoneIn("America/Denver");
  await backToFront("app");

  expect(before).toContain("Dec 22");
  expect(page.text()).toContain("Dec 21");
});
