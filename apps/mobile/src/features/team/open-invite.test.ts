// Spec: agent-os/specs/2026-12-25-1950-invite-link-opens: a tapped link always opens its invite, and
// a link can be pasted. Runs the real route, screens and hooks.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { bad, fakeRoutes, good, leave, open, seen, settle, start } from "../../../test/screen.fake";
import TodayRoute from "../../app/(tabs)/today";
import JoinRoute from "../../app/join";
import { invitationKey, inviteTokens } from "./join-invite";

const links = vi.hoisted(() => ({
  /** The last link the phone opened the app with. */
  last: null as string | null,
  listeners: new Set<(url: string) => void>(),
}));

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
// As expo-linking 58 for an app that was already open: `useURL` never gets a link that came before
// the screen, `useLinkingURL` starts with it.
vi.mock("expo-linking", async () => {
  const { useState } = (await (await import("../../../test/screen.fake")).react()) as unknown as {
    useState<T>(first: T): [T, (to: T) => void];
  };
  const useLink = (first: string | null) => {
    const [url, set] = useState(first);
    links.listeners.add(set);
    return url;
  };
  return { useURL: () => useLink(null), useLinkingURL: () => useLink(links.last) };
});
vi.mock("expo-crypto", async () => (await import("../../../test/screen.fake")).expoCrypto());
vi.mock("expo-file-system", async () =>
  (await import("../../../test/screen.fake")).expoFileSystem(),
);
vi.mock("expo-sharing", async () => (await import("../../../test/screen.fake")).expoSharing());
vi.mock("../auth", async () => ({
  ...(await (await import("../../../test/screen.fake")).auth()),
  refreshSession: async () => undefined,
}));
vi.mock("../new-job", async () => (await import("../../../test/screen.fake")).newJob());
vi.mock("../shell", async () => ({
  ...(await (await import("../../../test/screen.fake")).shell()),
  ...(await vi.importActual<object>("../shell/components/EditPage")),
  BusinessesLeftOutNotice: () => null,
  useBusinessNames: () => [],
}));
vi.mock("../picker-field", async () => (await import("../../../test/screen.fake")).pickerField());
vi.mock("../brand", () => ({ AppLogo: "AppLogo", Mascot: "Mascot" }));
vi.mock("../appearance", () => ({
  useDayOnPage: () => undefined,
  useIsNewLook: () => seen.isNewLook,
}));
// Today's other parts have tests of their own; a person in no business has none.
vi.mock("../board", () => ({
  boardBusinesses: () => [],
  useBoards: () => [],
  useMayShowGetStarted: () => false,
}));
vi.mock("../my-schedule", () => ({ hasScheduleRow: () => false }));
vi.mock("../tech-job", () => ({
  acceptsJobs: () => false,
  useTechDay: () => ({ problem: null }),
  useTodayOffers: () => ({ count: 0 }),
}));
vi.mock("../job-routes", () => ({ seesAll: () => false }));
vi.mock("../job-words", () => ({ moneyText: String }));

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const ONE = "one-9_abc-123k7Qx9_abc-123k7Qx9_abc-123abcd";
const TWO = "two-9_abc-123k7Qx9_abc-123k7Qx9_abc-123abcd";
const NAMES: Record<string, string> = { [ONE]: "Bright Home", [TWO]: "Fast Fix" };
const appLink = (token: string) => `jovi://join#t=${token}`;

let api: ReturnType<typeof fakeRoutes>;
let myPhone: string | null = null;

beforeEach(async () => {
  await start("2026-12-25T15:00:00.000Z");
  links.last = null;
  myPhone = null;
  links.listeners.clear();
  inviteTokens.clear();
  seen.businesses = {};
  seen.isNewLook = false;
  seen.router.push.mockClear();
  seen.router.replace.mockClear();
  api = fakeRoutes({
    previewInvite: ({ body }) => {
      const businessName = NAMES[String(body?.token)];
      return businessName ? good({ invite: { businessName } }) : bad("invite_not_found", 404);
    },
    listMyBusinesses: () => good({ businesses: [] }),
    getMyLogin: () =>
      good({ email: "ann@example.com", username: null, name: "Ann", phone: myPhone }),
    joinInvite: () => good({ business: { id: A, name: "Bright Home" } }),
  });
});
afterEach(async () => {
  await leave();
  vi.useRealTimers();
});

describe("a tapped link", () => {
  it("Given the app is already open, when an invite link is tapped, then the Invitation screen names the business", async () => {
    links.last = appLink(ONE);
    seen.signedIn = false;

    const page = await open(JoinRoute);

    expect(page.text()).toContain("Join Bright Home");
    await page.press("New to Servlex? Create an account");
    expect(seen.router.replace.mock.calls).toEqual([["/create-account"]]);
    expect(inviteTokens.peek()).toBe(ONE);
  });

  it("Given an invite is on screen, when another link is tapped, then it names the other business and joins that one", async () => {
    links.last = appLink(ONE);
    const page = await open(JoinRoute);
    expect(page.text()).toContain("Join Bright Home?");

    for (const hear of links.listeners) hear(appLink(TWO));
    await settle();

    expect(page.text()).toContain("Join Fast Fix?");
    await page.press("Join this business");
    expect(api.asked("joinInvite")).toEqual([{ body: { token: TWO } }]);
  });

  it("Given a person already on the team, when they press Join, then it says so and they stay on the sheet", async () => {
    links.last = appLink(ONE);
    seen.businesses = { [A]: ["team.manage"] };
    const page = await open(JoinRoute);

    await page.press("Join this business");

    expect(page.text()).toContain("You're already on this team");
    // Reading the invite again would swap the sheet for its loading state, and the words with it.
    expect(api.asked("previewInvite")).toHaveLength(1);
    expect(seen.router.replace).not.toHaveBeenCalled();
  });
});

// Spec: agent-os/specs/2026-12-28-1400-servlex-look (B938)
describe("an invite in the new look", () => {
  beforeEach(() => {
    seen.isNewLook = true;
    links.last = appLink(ONE);
  });

  it.each([true, false])(
    "Given signed in is %s, then it names the business and what the tech gets",
    async (signedIn) => {
      seen.signedIn = signedIn;
      const text = (await open(JoinRoute)).text();

      expect(text).toContain("Join Bright Home");
      expect(text).toContain("Bright Home sends you jobs here.");
      expect(text).toContain("You see what you made");
      expect(text).toContain("You choose what you take");
    },
  );

  it("Given a person in another business, then it is named, and their role is not", async () => {
    seen.businesses = { [A]: ["team.manage"] };
    api.routes.listMyBusinesses = () => good({ businesses: [{ id: A, name: "Coast Locks" }] });
    const text = (await open(JoinRoute)).text();
    expect(text).toContain("Coast Locks");
    expect(text).not.toContain("Technician");
  });

  it("Given Join the team is pressed, then it joins with the token of the link", async () => {
    const page = await open(JoinRoute);
    await page.press("Join the team");
    expect(api.asked("joinInvite")).toEqual([{ body: { token: ONE } }]);
  });
});

// Spec: agent-os/specs/2026-12-26-1615-phone-any-country
describe("the tech's own phone", () => {
  const FIELD = "Your work phone (optional)";

  it("Given a person with a phone, when the sheet opens, then it shows theirs to confirm, and they can give another", async () => {
    links.last = appLink(ONE);
    myPhone = "+15125550177";
    const page = await open(JoinRoute);
    expect(page.field(FIELD)?.value).toBe("512-555-0177");

    await page.type(FIELD, "+972 050-123-4567");
    await page.press("Join this business");

    expect(api.asked("joinInvite")).toEqual([{ body: { token: ONE, phone: "+972501234567" } }]);
  });

  it("Given a bad phone, when Join is pressed, then the field says so and nothing is asked until it is fixed", async () => {
    links.last = appLink(ONE);
    const page = await open(JoinRoute);

    await page.type(FIELD, "050");
    await page.press("Join this business");
    expect(page.field(FIELD)?.error).toBe("Check the phone number and its country");
    expect(api.asked("joinInvite")).toEqual([]);

    await page.type(FIELD, "");
    await page.press("Join this business");
    expect(api.asked("joinInvite")).toEqual([{ body: { token: ONE } }]);
  });
});

describe("two links at once", () => {
  it("Given the sheets of two links are open, then each keeps its own key, with no token in it", () => {
    const one = invitationKey(ONE);
    const two = invitationKey(TWO);

    expect(two).not.toEqual(one);
    expect(invitationKey(ONE)).toEqual(one);
    expect(JSON.stringify([one, two])).not.toMatch(/abc/);
  });
});

describe("a pasted link", () => {
  it.each([
    `https://app.example.com/join#t=${ONE}`,
    `Bright Home invited you to join the team on Servlex: https://app.example.com/join#t=${ONE}`,
  ])(
    "Given Join a team, when the link or the whole message is pasted, then the invite opens (%s)",
    async (text) => {
      // An old link was opened before: it must not come back.
      links.last = appLink(TWO);
      const page = await open(JoinRoute, { paste: "1" });
      expect(page.text()).not.toContain("Fast Fix");

      await page.type("Invite link", text);
      await page.press("Open the invite");

      expect(page.text()).toContain("Join Bright Home?");
      await page.press("Join this business");
      expect(seen.router.replace.mock.calls).toEqual([["/"]]);
    },
  );

  it("Given other text, then it says that is not an invite link and asks nothing", async () => {
    const page = await open(JoinRoute, { paste: "1" });

    await page.type("Invite link", "hello");
    await page.press("Open the invite");

    expect(page.text()).toContain("That's not an invite link");
    expect(api.asked("previewInvite")).toEqual([]);
  });
});

describe("a person in no business", () => {
  it('Given a person in no business, when Today opens, then it offers Join a team and not "Coming soon"', async () => {
    const page = await open(TodayRoute);

    expect(page.text()).toContain("Join a team");
    expect(page.text()).not.toContain("Coming soon");
    await page.press("Paste an invite link");
    expect(seen.router.push.mock.calls).toEqual([["/join?paste=1"]]);
  });
});
