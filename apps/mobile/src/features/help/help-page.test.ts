// Spec: agent-os/specs/2026-12-26-1630-phone-owner-job-v4 (B643), "Help". The real route, drawn. Which
// questions a person sees, and every answer of Send feedback: help.test.ts.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  bad,
  fakeRoutes,
  good,
  leave,
  open,
  type Page,
  seen,
  start,
} from "../../../test/screen.fake";
import HelpRoute from "../../app/help";

vi.mock("react", async () => (await import("../../../test/screen.fake")).react());
vi.mock("react-native", async () => (await import("../../../test/screen.fake")).reactNative());
vi.mock("react-native-safe-area-context", async () =>
  (await import("../../../test/screen.fake")).safeArea(),
);
vi.mock("@jovi/ui", async () => (await import("../../../test/screen.fake")).ui());
vi.mock("expo-router", async () => (await import("../../../test/screen.fake")).expoRouter());
vi.mock("expo-crypto", async () => (await import("../../../test/screen.fake")).expoCrypto());
vi.mock("../auth", async () => (await import("../../../test/screen.fake")).auth());
vi.mock("../shell", async () => (await import("../../../test/screen.fake")).shell());
vi.mock("../appearance", () => ({ useIsNewLook: () => false }));
vi.mock("../brand", () => ({ AppLogo: "AppLogo", Mascot: "Mascot" }));
// Native parts: node has none.
vi.mock("./app-version", () => ({
  appVersion: () => ({ version: "1.0.0", build: "42" }),
  deviceName: () => "iPhone 15, iOS 18.2",
}));
vi.mock("../../config", () => ({
  config: {
    EXPO_PUBLIC_API_URL: "https://api.example.com",
    EXPO_PUBLIC_SUPPORT_EMAIL: "support@example.com",
  },
}));

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const FEEDBACK = "Send feedback";
const isInCard = (page: Page) => {
  const words = page.words();
  return words.indexOf("Send") > 0 && words.indexOf("Send") < words.indexOf("Common questions");
};

beforeEach(async () => {
  await start("2026-12-26T16:00:00.000Z");
  seen.businesses = { [A]: ["team.manage", "settlement.manage", "job.view_all", "job.close"] };
});
afterEach(async () => {
  await leave();
  vi.useRealTimers();
});

describe("Help", () => {
  it("Given Help, then its header, the contact card, Common questions and About show the same words in the same order, all from v4 parts, with the version at the end of its row", async () => {
    const page = await open(HelpRoute);

    expect(page.words()).toEqual([
      "Settings",
      "Help",
      "Stuck? Ask me.",
      "Write to us, or look at the questions below.",
      "Email us",
      FEEDBACK,
      "support@example.com",
      "Common questions",
      "About",
      "Terms of Service",
      "Privacy Policy",
      "App version",
      "1.0.0 (42)",
    ]);
    expect(page.parts("DisclosureRow").map(({ question }) => question)).toEqual([
      "How do I invite a tech?",
      "How is the money split worked out?",
      "How do I settle up with a tech?",
      "How do I send an estimate?",
      "Can I close a job without internet?",
    ]);
    expect(page.parts("PageSection").map(({ title }) => title)).toEqual([
      "Common questions",
      "About",
    ]);
    expect(page.row("App version")?.value).toBe("1.0.0 (42)");
    expect(page.oldKit()).toEqual([]);
  });

  // Holds before B643 too: a guard.
  it("Given Send feedback, when pressed, then its form opens in the card, and sending, its errors and its thanks are as before", async () => {
    const api = fakeRoutes({ sendFeedback: () => bad("not_found", 404) });
    const page = await open(HelpRoute);
    const before = page.field(FEEDBACK);

    await page.press(FEEDBACK);
    const isOpen = isInCard(page);
    await page.type(FEEDBACK, "More colors");
    await page.press("Send");
    const failed = page.field(FEEDBACK);
    api.routes.sendFeedback = () =>
      good({ feedback: { id: A, createdAt: "2026-12-26T16:00:00.000Z" } });
    await page.press("Send");

    expect(before).toBeUndefined();
    expect(isOpen).toBe(true);
    expect(failed).toMatchObject({
      value: "More colors",
      error: "We couldn't send it. Try again.",
    });
    expect(api.asked("sendFeedback").map(({ body }) => body?.text)).toEqual([
      "More colors",
      "More colors",
    ]);
    expect(page.words()).toEqual(
      expect.arrayContaining(["Thanks. We got your feedback.", "Need an answer? Email us."]),
    );
  });
});
