// Spec: agent-os/specs/2026-12-26-1900-phone-setup-first-steps (B473): Today of a person in no business. The
// real screen, cards and kept invite run on the stand-in.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { leave, open, seen, start } from "../../../test/screen.fake";
import { TodayScreen } from "./screens/TodayScreen";

vi.mock("react", async () => (await import("../../../test/screen.fake")).react());
vi.mock("react-native", async () => (await import("../../../test/screen.fake")).reactNative());
vi.mock("@tanstack/react-query", async () =>
  (await import("../../../test/screen.fake")).reactQuery(),
);
vi.mock("@jovi/ui", async () => (await import("../../../test/screen.fake")).ui());
vi.mock("expo-router", async () => (await import("../../../test/screen.fake")).expoRouter());
vi.mock("expo-crypto", async () => (await import("../../../test/screen.fake")).expoCrypto());
vi.mock("../me", () => ({ useMyName: () => undefined }));
vi.mock("../insights", () => ({ useEarnedToday: () => null }));
vi.mock("../auth", async () => (await import("../../../test/screen.fake")).auth());
vi.mock("../shell", async () => ({
  ...(await (await import("../../../test/screen.fake")).shell()),
  BusinessesLeftOutNotice: () => null,
  useBusinessNames: () => undefined,
}));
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
// The door needs native parts; the card and the kept invite are the real ones.
vi.mock("../team", async () => ({
  ...(await vi.importActual<object>("../team/components/JoinTeamCard")),
  ...(await vi.importActual<object>("../team/components/PendingJoin")),
}));
vi.mock("../team/components/JoinSheet", () => ({
  JoinSheet: ({ onClose }: { onClose: () => void }) => ({
    $$typeof: Symbol.for("react.transitional.element"),
    type: "Button",
    key: null,
    props: { onPress: onClose, children: "Not now" },
  }),
}));
vi.mock("../tech-job", () => ({
  acceptsJobs: () => false,
  useTechDay: () => ({ problem: null }),
  useTodayOffers: () => ({ count: 0 }),
}));

const START = "Set up my business";
const kept = async () =>
  (
    await vi.importActual<{
      inviteTokens: { keep: (token: string) => void; clear: () => void };
    }>("../team/join-invite")
  ).inviteTokens;

beforeEach(async () => {
  await start("2026-12-22T15:00:00.000Z");
  (await kept()).clear();
  seen.businesses = {};
});
afterEach(async () => {
  await leave();
  vi.useRealTimers();
});

describe("Today with no business", () => {
  it("Given a new account with no business and no invite, then Today offers setup, and joining a team under it", async () => {
    const page = await open(TodayScreen);

    await page.press(START);

    expect(page.text()).toContain("Start your own business");
    expect(page.text()).toContain("Join a team");
    expect(seen.router.navigate).toHaveBeenCalledWith("/set-up");
  });

  it("Given a person who came from a tech invite, then setup is not offered while they are asked to join", async () => {
    (await kept()).keep("token");
    const page = await open(TodayScreen);
    const asked = page.text();

    await page.press("Not now");

    expect(asked).not.toContain(START);
    expect(page.text()).toContain(START);
  });
});
