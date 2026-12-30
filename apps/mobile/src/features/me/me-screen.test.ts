// Spec: agent-os/specs/2026-12-24-0642-phone-last-screens-v4 (B354), "Me" and "Permissions": the Me tab.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeRoutes, good, leave, open, seen, start } from "../../../test/screen.fake";
import MeRoute from "../../app/(tabs)/me";
import { setUnsentSource } from "../shell";

vi.mock("expo-status-bar", () => ({ StatusBar: "StatusBar" }));
vi.mock("react", async () => (await import("../../../test/screen.fake")).react());
vi.mock("react-native", async () => (await import("../../../test/screen.fake")).reactNative());
vi.mock("react-native-safe-area-context", async () =>
  (await import("../../../test/screen.fake")).safeArea(),
);
vi.mock("@tanstack/react-query", async () =>
  (await import("../../../test/screen.fake")).reactQuery(),
);
vi.mock("@jovi/ui", async () => (await import("../../../test/screen.fake")).ui());
vi.mock("expo-secure-store", async () =>
  (await import("../../../test/screen.fake")).expoSecureStore(),
);
vi.mock("expo-router", async () => (await import("../../../test/screen.fake")).expoRouter());
vi.mock("expo-linking", async () => (await import("../../../test/screen.fake")).expoLinking());
vi.mock("expo-crypto", async () => (await import("../../../test/screen.fake")).expoCrypto());
vi.mock("expo-file-system", async () =>
  (await import("../../../test/screen.fake")).expoFileSystem(),
);
vi.mock("expo-sharing", async () => (await import("../../../test/screen.fake")).expoSharing());
vi.mock("../auth", async () => (await import("../../../test/screen.fake")).auth());
const look = vi.hoisted(() => ({ isNew: false }));
vi.mock("../appearance", async () => ({
  ...(await vi.importActual<object>("../appearance")),
  useIsNewLook: () => look.isNew,
}));
vi.mock("../brand", () => ({ AppLogo: "AppLogo", Mascot: "Mascot" }));
// The doors of the other cards also export screens: only what Me shows is real here.
vi.mock("../business-settings", async () => ({
  ...(await vi.importActual<object>("../business-settings/components/BusinessRows")),
}));
vi.mock("../customers", async () => ({
  ...(await vi.importActual<object>("../customers/customers")),
  ...(await vi.importActual<object>("../customers/components/CustomersLink")),
}));
vi.mock("../team", () => ({ useTeamRow: () => null }));
vi.mock("../search", () => ({}));
vi.mock("../new-job", () => ({}));

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const B = "0193b6a0-7c00-7000-8000-00000000000b";
const OWNER = ["business.manage", "team.manage", "job.view_all", "customer.view"];
const TECH = ["job.accept", "job.update_status", "balance.view_own"];

beforeEach(async () => {
  await start("2026-12-24T15:00:00.000Z");
  seen.businesses = { [A]: OWNER, [B]: OWNER };
  setUnsentSource(null);
  fakeRoutes({
    listMyBusinesses: () =>
      good({
        businesses: [
          { id: A, name: "Bright Home" },
          { id: B, name: "Fast Fix" },
        ],
      }),
  });
});
afterEach(async () => {
  look.isNew = false;
  await leave();
  vi.useRealTimers();
});

describe("Me", () => {
  it('Given an owner, then Me shows the businesses, Customers, "Your account" with Account, Notifications, Notification settings, Appearance (B675) and Help, and Sign out, in that order', async () => {
    const order = [
      "Bright Home",
      "Fast Fix",
      "Customers",
      "Your account",
      "Account",
      "Notifications",
      "Notification settings",
      "Appearance",
      "Join a team",
      "Help",
      "Sign out",
    ];

    const me = await open(MeRoute);

    expect(me.words().filter((word) => order.includes(word))).toEqual(order);
    expect(me.rows().map((row) => row.title)).toEqual(
      order.filter((word) => !["Your account", "Sign out"].includes(word)),
    );
    expect(me.parts("Button").map(({ variant }) => variant)).toEqual(["secondary"]);
    expect(me.oldKit()).toEqual([]);
  });

  it.each([
    ["Bright Home", `/business/${A}`],
    ["Account", "/login-security"],
    ["Notifications", "/notifications"],
    ["Notification settings", "/notifications/settings"],
    ["Appearance", "/appearance"],
    ["Join a team", "/join?paste=1"],
    ["Help", "/help"],
    ["Customers", "/customers"],
  ])(
    "Given each row of Me, when pressed, then it opens the same page as before (%s)",
    async (label, href) => {
      const me = await open(MeRoute);

      await me.press(label);

      expect(seen.router.push.mock.calls).toEqual([[href]]);
    },
  );

  it('Given changes that wait on the phone, when Sign out is pressed, then the warning shows as before and "Stay signed in" keeps the person in', async () => {
    const waiting = { moves: 1, closes: 1, photos: 0 };
    const drop = vi.fn(async () => undefined);
    setUnsentSource({
      read: async () => waiting,
      drop,
      tidy: async () => undefined,
      readAll: async () => ({
        waiting,
        refused: { moves: 0, closes: 0, photos: 0 },
        broken: false,
      }),
    });
    const me = await open(MeRoute);

    await me.press("Sign out");
    const warned = me.words();
    await me.press("Stay signed in");

    expect(warned).toContain("2 changes not sent yet");
    expect(warned).toContain("Sign out and drop them");
    expect(me.words()).not.toContain("2 changes not sent yet");
    expect(seen.signOut).not.toHaveBeenCalled();
    expect(drop).not.toHaveBeenCalled();
    expect(me.oldKit()).toEqual([]);
  });
});

describe("Permissions", () => {
  it("Given a tech, then Me has no business row and no Customers row, as before", async () => {
    seen.businesses = { [A]: TECH };

    const me = await open(MeRoute);

    expect(me.rows().map((row) => row.title)).toEqual([
      "Account",
      "Notifications",
      "Notification settings",
      "Appearance",
      "Join a team",
      "Help",
    ]);
  });
});

// Spec: agent-os/specs/2026-12-28-1400-servlex-look ("Me and settings on the phone", B935).
it("Given the new look, then the businesses stand first, the work, then the person's rows with their settings, and Log out is a link", async () => {
  look.isNew = true;
  const me = await open(MeRoute);

  expect(me.rows().map((row) => row.title)).toEqual([
    "Bright Home",
    "Fast Fix",
    "Customers",
    "Your account",
    "Notifications",
    "Look",
    "Join a team",
    "Help",
  ]);
  expect(me.parts("Button").map(({ variant }) => variant)).toEqual(["tertiary"]);
  await me.press("Notifications");
  expect(seen.router.push.mock.calls).toEqual([["/notifications/settings"]]);
});
