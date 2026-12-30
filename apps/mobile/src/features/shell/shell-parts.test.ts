// Spec: agent-os/specs/2026-12-24-0642-phone-last-screens-v4 (B354), "Shell and shared parts": the offline bar,
// the left out notice and "Coming soon". Which parts Today has: today/today.test.ts.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { leave, open, seen, start } from "../../../test/screen.fake";
import { APP_TABS, BusinessesLeftOutNotice, setWaitingCount, TabScreen } from "./index";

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
vi.mock("expo-linking", async () => (await import("../../../test/screen.fake")).expoLinking());
vi.mock("expo-crypto", async () => (await import("../../../test/screen.fake")).expoCrypto());
vi.mock("expo-file-system", async () =>
  (await import("../../../test/screen.fake")).expoFileSystem(),
);
vi.mock("expo-sharing", async () => (await import("../../../test/screen.fake")).expoSharing());
vi.mock("expo-status-bar", () => ({ StatusBar: "StatusBar" }));
vi.mock("../auth", async () => (await import("../../../test/screen.fake")).auth());
vi.mock("../brand", () => ({ AppLogo: "AppLogo", Mascot: "Mascot" }));

const behind = vi.hoisted(() => ({ useIsNewLook: () => false, usePageBackground: vi.fn() }));
vi.mock("../appearance", () => behind);

type Tab = (typeof APP_TABS)[number]["id"];
const tab = (id: Tab, props: Partial<Parameters<typeof TabScreen>[0]> = {}) =>
  open(() => TabScreen({ tab: id, children: "The tab's own", ...props }));

beforeEach(async () => {
  await start("2026-12-24T15:00:00.000Z");
  setWaitingCount(0);
});
afterEach(async () => {
  await leave();
  vi.useRealTimers();
});

describe("Shell and shared parts", () => {
  it.each(APP_TABS.map(({ id }) => id))(
    "Given the phone is offline or changes wait, then the offline bar's words and count show on each tab as before (%s)",
    async (id) => {
      const quiet = (await tab(id)).text();
      seen.offline = true;
      setWaitingCount(3);
      const offline = await tab(id);
      const offlineWords = offline.words();
      const icons = offline.icons();
      const alerts = offline.alerts();
      await leave();
      seen.offline = false;
      setWaitingCount(1);

      const waiting = await tab(id);

      expect(quiet).not.toMatch(/offline|waiting/);
      expect(offlineWords.join(" ")).toContain("You're offline");
      expect(offlineWords.join(" ")).toContain("Your updates will send when you're back.");
      expect(offlineWords.join(" ")).toContain("3 waiting");
      expect(waiting.text()).toContain("1 waiting to send");
      expect(waiting.text()).not.toContain("offline");
      expect(alerts).toBe(1);
      expect(icons).toContain("wifi-off");
    },
  );

  it("Given the login left some businesses out, then the notice shows on Today as before", async () => {
    const none = (await open(BusinessesLeftOutNotice)).text();
    seen.truncated = true;

    const today = await tab("today", {
      notice: { type: BusinessesLeftOutNotice, props: {}, key: null } as never,
    });

    expect(none).toBe("");
    expect(today.words()).toContain("Some businesses are not shown");
    expect(today.words()).toContain(
      "You belong to more businesses than the app can load at once. Jobs from some of them are missing here.",
    );
    expect(today.icons()).toContain("info");
    expect(today.alerts()).toBe(1);
    expect(today.oldKit()).toEqual([]);
  });

  it('Given someone with no part on Today, then "Coming soon" shows', async () => {
    const today = await tab("today", { children: undefined });

    expect(today.words()).toContain("Coming soon");
    expect(today.parts("EmptyRow").map(({ title }) => title)).toEqual(["Coming soon"]);
  });

  // Spec: agent-os/specs/2026-12-28-1000-full-page-backgrounds
  it("Given a background, then each tab gets it, only Today may have the mascot, and with a drawing the end has room for it", async () => {
    const endOf = async (id: Tab, background?: { isDrawn: boolean }) => {
      behind.usePageBackground.mockReset().mockReturnValue(background);
      const page = await tab(id);
      const [scroll] = page.parts("ScrollView");
      expect(page.parts("TabPage")[0]?.background).toBe(background);
      const [{ isToday }] = behind.usePageBackground.mock.lastCall as [{ isToday: boolean }];
      expect(isToday).toBe(id === "today");
      return (scroll as unknown as { contentContainerStyle: { paddingBottom: number } })
        .contentContainerStyle.paddingBottom;
    };

    const color = await endOf("today", { isDrawn: false });
    const drawing = await endOf("money", { isDrawn: true });
    const clean = await endOf("me");

    expect(color).toBe(clean);
    expect(drawing).toBeGreaterThan(clean + 100);
  });
});
