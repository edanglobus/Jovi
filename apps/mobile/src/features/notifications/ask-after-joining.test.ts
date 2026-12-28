// Spec: agent-os/specs/2026-12-26-2030-ask-for-notifications (B790): the real Today, its kept invite and
// the page run on the stand-in.
import { permissionKeys } from "@jovi/shared";
import { Platform } from "react-native";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { leave, open, seen, settle, signInAs, start } from "../../../test/screen.fake";
import TodayRoute from "../../app/(tabs)/today";
import PermissionRoute from "../../app/notifications/permission";
import { deviceStorage } from "../auth";
import { askOnce } from "./ask-once";
import { expoPushDevice } from "./expo-push-device";
import type { FakePushDevice } from "./fake-push-device";

vi.mock("react", async () => (await import("../../../test/screen.fake")).react());
vi.mock("react-native", async () => (await import("../../../test/screen.fake")).reactNative());
vi.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 47, bottom: 34 }),
}));
vi.mock("@tanstack/react-query", async () =>
  (await import("../../../test/screen.fake")).reactQuery(),
);
vi.mock("@jovi/ui", async () => (await import("../../../test/screen.fake")).ui());
vi.mock("expo-router", async () => (await import("../../../test/screen.fake")).expoRouter());
vi.mock("../auth", async () => (await import("../../../test/screen.fake")).auth());
vi.mock("../new-job", async () => (await import("../../../test/screen.fake")).newJob());
vi.mock("../shell", async () => ({
  ...(await (await import("../../../test/screen.fake")).shell()),
  BusinessesLeftOutNotice: () => null,
  useBusinessNames: () => undefined,
}));
vi.mock("./expo-push-device", async () => {
  const { fakePushDevice } = await import("./fake-push-device");
  const device = fakePushDevice();
  return { expoPushDevice: () => device };
});
// Its parts need native code; the hook and the page are the real ones.
vi.mock("../notifications", async () => ({
  NotificationsBell: () => null,
  ...(await vi.importActual<object>("./hooks/use-ask-after-joining")),
  ...(await vi.importActual<object>("./screens/PermissionExplainerScreen")),
}));
vi.mock("../appearance", () => ({ useDayOnPage: () => undefined, useIsNewLook: () => false }));
vi.mock("../brand", () => ({ Mascot: "Mascot" }));
vi.mock("../me", () => ({ useMyName: () => undefined }));
vi.mock("../insights", () => ({ useEarnedToday: () => null }));
vi.mock("../board", () => ({
  boardBusinesses: () => [],
  useBoards: () => [],
  useMayShowGetStarted: () => false,
  GetStartedCard: () => null,
}));
vi.mock("../do-now", () => ({ DoNowDialog: () => null }));
vi.mock("../my-schedule", () => ({ hasScheduleRow: () => false, MyScheduleLink: () => null }));
vi.mock("../set-up", () => ({ StartBusinessCard: () => null }));
vi.mock("../team", async () => ({
  ...(await vi.importActual<object>("../team/components/PendingJoin")),
  JoinTeamCard: () => null,
}));
vi.mock("../team/components/JoinSheet", () => ({
  JoinSheet: ({ onClose }: { onClose: () => void }) => ({
    $$typeof: Symbol.for("react.transitional.element"),
    type: "Button",
    key: null,
    props: { onPress: onClose, children: "Join" },
  }),
}));
vi.mock("../tech-job", () => ({
  acceptsJobs: () => false,
  jobRoute: () => null,
  useTechDay: () => ({ problem: null }),
  useTodayOffers: () => ({ count: 0, problem: null }),
  LaterJobs: () => null,
  NextJob: () => null,
  OfferCards: () => null,
  OutboxBar: () => null,
  TakingJobs: () => null,
}));

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const TECH = ["job.accept"];
const OWNER = [...permissionKeys];
const PAGE = "/notifications/permission";
const phone = expoPushDevice() as FakePushDevice;
const opened = () => seen.router.push.mock.calls.map(([href]) => href);
const kept = async () =>
  (
    await vi.importActual<{
      inviteTokens: { keep: (token: string) => void; clear: () => void };
    }>("../team/join-invite")
  ).inviteTokens;

beforeEach(async () => {
  await start("2026-12-22T15:00:00.000Z");
  (await kept()).clear();
  seen.focused = true;
  seen.businesses = { [A]: TECH };
  Object.assign(phone, { permission: "undetermined", answer: "granted", asked: 0 });
});
afterEach(async () => {
  vi.restoreAllMocks();
  await leave();
  Platform.OS = "ios";
  vi.useRealTimers();
});

describe("when Today asks", () => {
  it('Given a person in a business whose phone was never asked, when Today opens, then "Don\'t miss a job" opens, and the phone itself is not asked yet', async () => {
    await open(TodayRoute);

    expect(opened()).toEqual([PAGE]);
    expect(phone.asked).toBe(0);
  });

  it("Given a person in no business, then nothing opens; when they are in one, then it opens", async () => {
    seen.businesses = {};
    await open(TodayRoute);
    const before = opened();

    seen.businesses = { [A]: OWNER };
    await settle();

    expect(before).toEqual([]);
    expect(opened()).toEqual([PAGE]);
  });

  it("Given a person asked to join a team, then nothing opens over the join sheet; when it closes, then it opens", async () => {
    (await kept()).keep("token");
    const today = await open(TodayRoute);
    const before = opened();

    await today.press("Join");

    expect(before).toEqual([]);
    expect(opened()).toEqual([PAGE]);
  });

  it("Given another page opens while the note is saved, then nothing opens; when Today is back, then it opens", async () => {
    vi.spyOn(seen.kept, "set").mockImplementationOnce((key, value) => {
      Map.prototype.set.call(seen.kept, key, value);
      ask.isInFront = false;
      return seen.kept;
    });
    const ask = {
      isInFront: true,
      run: () =>
        askOnce({
          phone,
          storage: deviceStorage,
          userId: seen.userId,
          isInFront: () => ask.isInFront,
          open: () => seen.router.push(PAGE),
        }),
    };
    await ask.run();
    const before = opened();

    ask.isInFront = true;
    await ask.run();

    expect(before).toEqual([]);
    expect(opened()).toEqual([PAGE]);
  });

  it("Given a person in a business that sends them nothing, then nothing opens", async () => {
    seen.businesses = { [A]: [] };

    await open(TodayRoute);

    expect(opened()).toEqual([]);
  });

  it.each(["granted", "denied", "unavailable"] as const)(
    "Given a phone that said yes or no before, or that can't tell, then nothing opens (%s)",
    async (permission) => {
      phone.permission = permission;

      await open(TodayRoute);

      expect(opened()).toEqual([]);
    },
  );

  it("Given Today is not in front, then nothing opens; when it comes to the front, then it opens", async () => {
    seen.focused = false;
    await open(TodayRoute);
    const before = opened();

    seen.focused = true;
    await settle();

    expect(before).toEqual([]);
    expect(opened()).toEqual([PAGE]);
  });

  it("Given Today leaves the front before the phone has answered, then nothing opens; when it is back, then it opens", async () => {
    let answer: (status: "undetermined") => void = () => undefined;
    vi.spyOn(phone, "status").mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          answer = resolve;
        }),
    );
    await open(TodayRoute);
    seen.focused = false;
    await settle();
    answer("undetermined");
    await settle();
    const before = opened();

    seen.focused = true;
    await settle();

    expect(before).toEqual([]);
    expect(opened()).toEqual([PAGE]);
  });
});

describe("only once", () => {
  it.each([
    ["not answered", null],
    ["Not now", "Not now"],
  ])(
    'Given it was shown and not answered, or "Not now", when Today opens again, also after a restart, then nothing opens (%s)',
    async (_name, answer) => {
      await open(TodayRoute);
      const page = await open(PermissionRoute);
      if (answer) await page.press(answer);
      seen.focused = false;
      await settle();
      seen.focused = true;
      await settle();
      await leave();

      await open(TodayRoute);

      expect(opened()).toEqual([PAGE]);
    },
  );

  it("Given the person said yes, when they have a new phone that was never asked, then it opens there", async () => {
    await open(TodayRoute);
    const page = await open(PermissionRoute);
    await page.press("Turn on notifications");
    await leave();
    // What the old phone kept moves to the new one; its permission does not.
    phone.permission = "undetermined";

    await open(TodayRoute);

    expect(phone.asked).toBe(1);
    expect(opened()).toEqual([PAGE, PAGE]);
  });

  it("Given the page was answered from Me, also with a no that Android would ask again after, then Today does not open it", async () => {
    phone.answer = "undetermined";
    const page = await open(PermissionRoute);
    await page.press("Turn on notifications");

    await open(TodayRoute);

    expect(phone.asked).toBe(1);
    expect(opened()).toEqual([]);
  });

  it("Given an Android phone that said yes, when its notifications are turned off later, then nothing opens", async () => {
    Platform.OS = "android";
    const page = await open(PermissionRoute);
    await page.press("Turn on notifications");
    phone.permission = "undetermined";

    await open(TodayRoute);

    expect(opened()).toEqual([]);
  });

  it("Given another person signs in on the phone, then they are asked too", async () => {
    await open(TodayRoute);
    await leave();
    signInAs("0193b6a0-7c00-7000-8000-0000000000b1");

    await open(TodayRoute);

    expect(opened()).toEqual([PAGE, PAGE]);
  });

  it.each(["get", "set"] as const)(
    "Given the phone's storage can't be read or written, then nothing opens and Today works (%s)",
    async (way) => {
      vi.spyOn(console, "warn").mockImplementation(() => undefined);
      vi.spyOn(seen.kept, way).mockImplementation(() => {
        throw new Error("locked");
      });

      const today = await open(TodayRoute);

      expect(opened()).toEqual([]);
      expect(today.has("TabScreen")).toBe(true);
    },
  );
});

describe("the page", () => {
  const TECH_LINE =
    "Your businesses send new jobs as notifications. The first tech to accept gets the job.";

  it("Given a tech, then the page has the words it had", async () => {
    const page = await open(PermissionRoute);

    expect(page.words()).toEqual(
      expect.arrayContaining([
        "Don't miss a job",
        TECH_LINE,
        "Accept from the lock screen",
        "Only job alerts",
      ]),
    );
    expect(page.text()).not.toContain("A tech takes a job");
  });

  it("Given someone who sends jobs, then it says what they hear about, and nothing about the first tech to accept", async () => {
    seen.businesses = { [A]: OWNER };

    const page = await open(PermissionRoute);

    expect(page.words()).toEqual(
      expect.arrayContaining([
        "Don't miss a job",
        "Know what happens with your jobs, also when the app is closed.",
        "A tech takes a job",
        "A job is closed",
        "A tech gives a job back",
        "Turn on notifications",
        "Not now",
      ]),
    );
    expect(page.text()).not.toMatch(/first tech|lock screen/);
  });

  it("Given the page, then its title has room for the phone's clock", async () => {
    const page = await open(PermissionRoute);

    expect(page.parts("SheetPage")[0]).toMatchObject({ topInset: 47, bottomInset: 34 });
  });
});
