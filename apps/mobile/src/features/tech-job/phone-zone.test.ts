// Spec: agent-os/specs/2026-12-24-0643-phone-estimates, "Tech job page (B556)": the phone's zone is read
// when a page draws, not once when the app opens. The real job head, rows and offers hook run on the
// stand-in screen.
import type { JobWork } from "@jovi/shared";
import { jsx } from "react/jsx-runtime";
import { Text } from "react-native";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  backToFront,
  good,
  leave,
  open,
  phoneIn,
  seen,
  settle,
  start,
} from "../../../test/screen.fake";
import { A, at, jobId, offer, scheduled, TECH, workOf } from "../../../test/today.fake";
import { CanceledJob } from "./components/CanceledJob";
import { JobHead } from "./components/JobHead";
import { useTodayOffers } from "./hooks/use-today-offers";
import { OfferScreen } from "./screens/OfferScreen";

vi.mock("react", async () => (await import("../../../test/screen.fake")).react());
vi.mock("react-native", async () => (await import("../../../test/screen.fake")).reactNative());
vi.mock("@tanstack/react-query", async () =>
  (await import("../../../test/screen.fake")).reactQuery(),
);
vi.mock("@jovi/ui", async () => (await import("../../../test/screen.fake")).ui());
vi.mock("react-native-safe-area-context", async () =>
  (await import("../../../test/screen.fake")).safeArea(),
);
vi.mock("expo-router", async () => (await import("../../../test/screen.fake")).expoRouter());
vi.mock("../appearance", () => ({ useIsNewLook: () => false }));
vi.mock("../auth", async () => ({
  ...(await (await import("../../../test/screen.fake")).auth()),
  refreshSession: async () => null,
  sessionStore: { state: () => ({ status: "loading" }), subscribe: () => () => undefined },
}));
vi.mock("../shell", async () => (await import("../../../test/screen.fake")).shell());
vi.mock("../my-schedule", () => ({ scheduleKey: ["mySchedule"] }));
vi.mock("./hooks/phone-location", () => ({ phoneLocation: { status: async () => "denied" } }));
vi.mock("./tech-today", async (original) => ({
  ...(await original<object>()),
  offerMilesOptions: () => ({ queryKey: ["miles"], queryFn: () => null }),
}));

const CHICAGO = "America/Chicago";
const DENVER = "America/Denver";

const work: JobWork = workOf(scheduled("c1", "17:15"), "Sarah Miller");
const Head = () => jsx(JobHead, { work, status: "accepted", onOpen: () => undefined });
const Offers = () =>
  jsx(Text, {
    children: useTodayOffers(true)
      .cards.map((one) => one.line)
      .join(" "),
  });
const Offer = () => jsx(OfferScreen, { businessId: A, jobId: jobId("c1") });
const Canceled = () =>
  jsx(CanceledJob, {
    job: {
      id: jobId("c1"),
      number: 1042,
      businessName: "Key Pro",
      jobType: { name: "Lockout", icon: "key" },
      start: at("17:15"),
      canceledAt: at("09:00"),
      reason: null,
    },
  });

beforeEach(async () => {
  await start("2026-12-22T15:41:00.000Z");
  phoneIn(CHICAGO);
  seen.businesses = { [A]: TECH };
  seen.api = (id) => good(id === "getOffer" ? { offer: offer("c1") } : { offers: [offer("c1")] });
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
    // Spec: agent-os/specs/2026-12-26-1010-time-zone-after-trip (B706)
    ["an open offer", Offer],
    ["a canceled job", Canceled],
  ])(
    "Given the phone's time zone changes while the app is open, when %s draws again, then its times are in the new zone",
    async (_, part) => {
      const page = await open(part);
      const before = page.text();

      phoneIn(DENVER);
      await settle();

      expect(before).toContain("5:15 PM");
      expect(page.text()).toContain("4:15 PM");
      expect(page.text()).not.toContain("5:15 PM");
    },
  );

  // The stand-in draws everything again; a real page only when something in it changed.
  it("Given an open offer, when the app comes to the front, then the page draws again by itself", async () => {
    const page = await open(Offer);

    expect(seen.appListeners.size).toBe(1);
    phoneIn(DENVER);
    await backToFront("app");

    expect(page.text()).toContain("4:15 PM");
  });
});
