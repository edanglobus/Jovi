// Spec: agent-os/specs/2026-12-24-0642-phone-last-screens-v4 (B354), "Shell and shared parts": Business settings
// on `PageSection` and the shared `EditPage`. What its rows and fields say: business-page and edit tests.
import type { RouteContract } from "@jovi/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { leave, open, seen, settle, start } from "../../../test/screen.fake";
import EditRoute from "../../app/business/[businessId]/[part]";
import BusinessRoute from "../../app/business/[businessId]/index";
import {
  A,
  asked,
  auth as fakeAuth,
  NAME,
  NOW,
  OWNER,
  reset,
  SERVER_ERROR,
  world,
} from "./fake-business";

vi.mock("react", async () => (await import("../../../test/screen.fake")).react());
vi.mock("react-native", async () => (await import("../../../test/screen.fake")).reactNative());
vi.mock("react-native-safe-area-context", async () =>
  (await import("../../../test/screen.fake")).safeArea(),
);
vi.mock("@tanstack/react-query", async () =>
  (await import("../../../test/screen.fake")).reactQuery(),
);
vi.mock("../appearance", () => ({ useIsNewLook: () => false, usePageBackground: () => undefined }));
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
// Team's read comes through the team door, which also exports screens: only its plain parts here.
vi.mock("../team", async () => ({
  ...(await vi.importActual<object>("../team/team")),
  ...(await vi.importActual<object>("../team/hooks/use-team")),
}));

beforeEach(async () => {
  await start(NOW.toISOString());
  reset();
  seen.businesses = { [A]: OWNER };
  seen.api = (id, input) =>
    fakeAuth.api.call({ id } as RouteContract, input as Parameters<typeof fakeAuth.api.call>[1]);
});
afterEach(async () => {
  await leave();
  vi.useRealTimers();
});

describe("Shell and shared parts", () => {
  it("Given Customers and Business settings, then they look and work as before on `CardPart`, `PageSection` and the shared `EditPage` (Business settings)", async () => {
    const page = await open(BusinessRoute, { businessId: A });

    await page.press("Address");

    expect(page.words()).toContain(NAME);
    expect(page.parts("PageSection").map(({ title }) => title)).toEqual([
      "What customers see",
      "Work and pay",
      "People",
      "Region",
    ]);
    expect(page.rows().map((row) => row.title)).toEqual([
      "Name and phone",
      "Address",
      "Google reviews",
      "Job types and prices",
      "Tech share",
      "Settle-up day",
      "Who keeps the tax",
      "Team",
      "Invite a tech",
      "Time zone",
    ]);
    expect(seen.router.push.mock.calls).toEqual([[`/business/${A}/address`]]);
  });

  it("Given Customers and Business settings, then they look and work as before on `CardPart`, `PageSection` and the shared `EditPage` (an edit page)", async () => {
    world.answers.setBusinessSplit = SERVER_ERROR;
    const edit = await open(EditRoute, { businessId: A, part: "share" });
    const type = edit.parts("TextInput")[0]?.onChangeText as (text: string) => void;
    type("40");
    await settle();

    await edit.press("Save");
    const refused = edit.words();
    delete world.answers.setBusinessSplit;
    await edit.press("Save");
    const saved = seen.router.back.mock.calls.length;
    await edit.press("Business");

    expect(refused.length).toBeGreaterThan(0);
    expect(asked("setBusinessSplit").map(({ input }) => input.body?.defaultTechPercent)).toEqual([
      40, 40,
    ]);
    expect(saved).toBe(1);
    expect(seen.router.back).toHaveBeenCalledTimes(2);
  });
});
