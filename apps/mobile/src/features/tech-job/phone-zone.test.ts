// Spec: agent-os/specs/2026-12-24-0643-phone-estimates, "Tech job page (B556)": the phone's zone is read
// when a page draws, not once when the app opens. The real job head, rows and offers hook run on the
// stand-in screen.
import type { JobWork } from "@jovi/shared";
import { jsx } from "react/jsx-runtime";
import { Text } from "react-native";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { leave, open, seen, settle, start } from "../../../test/screen.fake";
import { JobHead } from "./components/JobHead";
import { A, offer, scheduled, TECH, workOf } from "./fake-today";
import { useTodayOffers } from "./hooks/use-today-offers";

vi.mock("react", async () => (await import("../../../test/screen.fake")).react());
vi.mock("react-native", async () => (await import("../../../test/screen.fake")).reactNative());
vi.mock("@tanstack/react-query", async () =>
  (await import("../../../test/screen.fake")).reactQuery(),
);
vi.mock("@jovi/ui", async () => (await import("../../../test/screen.fake")).ui());
vi.mock("expo-router", async () => (await import("../../../test/screen.fake")).expoRouter());
vi.mock("../auth", async () => ({
  ...(await (await import("../../../test/screen.fake")).auth()),
  refreshSession: async () => null,
  sessionStore: { state: () => ({ status: "loading" }), subscribe: () => () => undefined },
}));
vi.mock("../shell", async () => (await import("../../../test/screen.fake")).shell());
vi.mock("../my-schedule", () => ({ scheduleKey: ["mySchedule"] }));
vi.mock("./hooks/phone-location", () => ({ phoneLocation: {} }));
vi.mock("./tech-today", async (original) => ({
  ...(await original<object>()),
  offerMilesOptions: () => ({ queryKey: ["miles"], queryFn: () => null }),
}));

const CHICAGO = "America/Chicago";
const DENVER = "America/Denver";
let phoneIsIn = CHICAGO;

const work: JobWork = workOf(scheduled("c1", "17:15"), "Sarah Miller");
const Head = () => jsx(JobHead, { work, status: "accepted", onOpen: () => undefined });
const Offers = () =>
  jsx(Text, {
    children: useTodayOffers(true)
      .cards.map((one) => one.line)
      .join(" "),
  });

beforeEach(async () => {
  await start("2026-12-22T15:41:00.000Z");
  phoneIsIn = CHICAGO;
  // A formatter that is given no zone uses the phone's, as on a phone. It is called with and without `new`.
  type Args = [string?, Intl.DateTimeFormatOptions?];
  const make = (Real: typeof Intl.DateTimeFormat, [locale, options]: Args) =>
    new Real(locale, { timeZone: phoneIsIn, ...options });
  const DateTimeFormat = new Proxy(Intl.DateTimeFormat, {
    construct: (real, args) => make(real, args as Args),
    apply: (real, _, args) => make(real, args as Args),
  });
  vi.stubGlobal("Intl", Object.create(Intl, { DateTimeFormat: { value: DateTimeFormat } }));
  seen.businesses = { [A]: TECH };
  seen.api = () => ({ ok: true, value: { offers: [offer("c1")] } });
});
afterEach(async () => {
  await leave();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("the phone's own time zone (B556)", () => {
  it.each([
    ["the job page", Head],
    ["Today", Offers],
  ])(
    "Given the phone's time zone changes while the app is open, when %s draws again, then its times are in the new zone",
    async (_, part) => {
      const page = await open(part);
      const before = page.text();

      phoneIsIn = DENVER;
      await settle();

      expect(before).toContain("5:15 PM");
      expect(page.text()).toContain("4:15 PM");
      expect(page.text()).not.toContain("5:15 PM");
    },
  );
});
