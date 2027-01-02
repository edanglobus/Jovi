// Spec: agent-os/specs/2026-12-28-1400-servlex-look (B938): Welcome, log in and create an account.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeRoutes, leave, open, seen as phone, start } from "../../../test/screen.fake";
import { CreateAccountScreen } from "./screens/CreateAccountScreen";
import { LogInScreen } from "./screens/LogInScreen";
import { WelcomeScreen } from "./screens/WelcomeScreen";

const seen = vi.hoisted(() => ({ isNewLook: true }));
vi.mock("react", async () => (await import("../../../test/screen.fake")).react());
vi.mock("react-native", async () => (await import("../../../test/screen.fake")).reactNative());
vi.mock("react-native-safe-area-context", async () =>
  (await import("../../../test/screen.fake")).safeArea(),
);
vi.mock("@jovi/ui", async () => (await import("../../../test/screen.fake")).ui());
vi.mock("expo-router", async () => (await import("../../../test/screen.fake")).expoRouter());
vi.mock("expo-status-bar", () => ({ StatusBar: "StatusBar" }));
vi.mock("../brand", () => ({ AppLogo: "AppLogo", MascotWithApp: "MascotWithApp" }));
vi.mock("../appearance", async () => ({
  ...(await vi.importActual<object>("../appearance/components/LightClock")),
  useIsNewLook: () => seen.isNewLook,
}));
vi.mock("./device-storage", () => ({ deviceStorage: {} }));
vi.mock("./app-auth", async () => ({
  ...(await (await import("../../../test/screen.fake")).auth()),
  deviceId: { get: async () => null },
  sessionAdopter: { adoptSession: async () => true },
}));

beforeEach(async () => {
  await start("2026-12-29T15:00:00.000Z");
  fakeRoutes({});
});
afterEach(async () => {
  await leave();
  vi.useRealTimers();
});

const wordsOf = async (screen: () => unknown, isNewLook: boolean) => {
  seen.isNewLook = isNewLook;
  return (await open(screen as never)).text();
};

describe("the first pages", () => {
  it("Given the new look, then log in and create an account don't say their title twice", async () => {
    expect(await wordsOf(LogInScreen, true)).not.toContain("where the day stands");
    expect(await wordsOf(CreateAccountScreen, true)).not.toContain("the email you check most");
  });

  it("Given the old look, then both keep their line", async () => {
    expect(await wordsOf(LogInScreen, false)).toContain("where the day stands");
    expect(await wordsOf(CreateAccountScreen, false)).toContain("the email you check most");
  });

  it("Given the new look, then Create an account comes before Log in on Welcome", async () => {
    const text = await wordsOf(WelcomeScreen, true);
    expect(text).toContain("Create an account");
    expect(text.indexOf("Create an account")).toBeLessThan(text.indexOf("Log in"));
  });

  it("Given Welcome is under another page, then the clock of the phone is not white", async () => {
    seen.isNewLook = true;
    expect((await open(WelcomeScreen)).parts("StatusBar")).toMatchObject([{ style: "light" }]);
    await leave();
    phone.focused = false;
    expect((await open(WelcomeScreen)).parts("StatusBar")).toEqual([]);
    phone.focused = true;
  });

  it.each([true, false])(
    "Given the new look is %s, then Welcome says what the app is for",
    async (isNew) => {
      expect(await wordsOf(WelcomeScreen, isNew)).toContain("Your day, sorted");
    },
  );
});
