// Spec: agent-os/specs/2026-12-23-0041-terms-privacy-pages (Links). The Terms and Privacy rows with
// the real switch: help.test.ts sets its own.
import type { ApiClient } from "@jovi/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { leave, open, type Page, seen, start } from "../../../test/screen.fake";
import HelpRoute from "../../app/help";
import { createHelp } from "./help";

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
  config: { EXPO_PUBLIC_API_URL: "https://api.example.com" },
}));

const helpAt = (apiUrl: string | undefined) =>
  createHelp({
    api: { call: (async () => undefined) as unknown as ApiClient["call"] },
    userId: "user-dani",
    session: { state: () => ({ status: "signed_out" }) },
    businesses: {},
    supportEmail: undefined,
    apiUrl,
    app: { version: "1.0.0", build: null },
    device: "iPhone 15, iOS 18.2",
    newKey: () => "key-1",
    openUrl: async () => undefined,
  });

describe("Help: Terms and Privacy (B325)", () => {
  it("Given the phone's Help, then the Terms and Privacy rows show with no mock of the switch", () => {
    const { legal } = helpAt("https://api.example.com").view();

    expect(legal).toEqual([
      { label: "Terms of Service", url: "https://api.example.com/terms" },
      { label: "Privacy Policy", url: "https://api.example.com/privacy" },
    ]);
  });
});

// Spec: agent-os/specs/2026-12-25-1947-help-and-email-limit. The real route, drawn.
describe("Terms and Privacy on the phone (B493)", () => {
  const TERMS = "Terms of Service";
  const PRIVACY = "Privacy Policy";
  const TERMS_FAILED = "We couldn't open it. Go to https://api.example.com/terms.";
  const PRIVACY_FAILED = "We couldn't open it. Go to https://api.example.com/privacy.";
  const noApp = () => seen.openUrl.mockRejectedValueOnce(new Error("no app opens it"));
  /** Every "We couldn't open it" line on the page. */
  const failedLines = (page: Page) =>
    page.words().filter((word) => word.startsWith("We couldn't open it"));

  beforeEach(async () => {
    await start("2026-12-25T20:00:00.000Z");
  });
  afterEach(async () => {
    await leave();
    vi.useRealTimers();
  });

  it.each([
    [TERMS, TERMS_FAILED],
    [PRIVACY, PRIVACY_FAILED],
  ])(
    'Given the phone can\'t open the address, when %s is tapped, then "%s" shows and is read aloud',
    async (label, line) => {
      const page = await open(HelpRoute);
      noApp();

      await page.press(label);

      expect(failedLines(page)).toEqual([line]);
      // An error FormNote is red and reads itself out.
      expect(page.parts("FormNote")).toContainEqual(
        expect.objectContaining({ tone: "error", children: line }),
      );
    },
  );

  it.each([TERMS, PRIVACY])(
    "Given that line shows, when a row is tapped again and opens, then the line is gone (%s)",
    async (next) => {
      const page = await open(HelpRoute);
      noApp();
      await page.press(TERMS);
      const before = failedLines(page);

      await page.press(next);

      expect(before).toEqual([TERMS_FAILED]);
      expect(failedLines(page)).toEqual([]);
    },
  );

  // A guard: it holds today.
  it.each([
    [TERMS, "https://api.example.com/terms"],
    [PRIVACY, "https://api.example.com/privacy"],
  ])("Given a row that opens, then no line shows (%s)", async (label, url) => {
    const page = await open(HelpRoute);

    await page.press(label);

    expect(seen.openUrl.mock.calls).toEqual([[url]]);
    expect(failedLines(page)).toEqual([]);
  });
});
