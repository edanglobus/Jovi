// Spec: agent-os/specs/2027-01-02-0800-built-app-review (B1014): the offer's page in the new look. What a press sends and
// what it answers: offer-page.test.ts.
import type { MySchedule, OfferView } from "@jovi/shared";
import { jsx } from "react/jsx-runtime";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { bad, fakeRoutes, good, leave, never, open, seen, start } from "../../../test/screen.fake";
import { A, jobId, offer, schedule, scheduled, TECH } from "../../../test/today.fake";
import { OfferScreen } from "./screens/OfferScreen";

const day = vi.hoisted(() => ({ schedule: undefined as MySchedule | undefined }));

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
// No session in the store: a refused call is not sent again with a new token (offer-press.test.ts).
vi.mock("../appearance", () => ({ useIsNewLook: () => true }));
vi.mock("../auth", async () => ({
  ...(await (await import("../../../test/screen.fake")).auth()),
  refreshSession: async () => null,
  sessionStore: { state: () => ({ status: "loading" }), subscribe: () => () => undefined },
}));
vi.mock("../shell", async () => (await import("../../../test/screen.fake")).shell());
vi.mock("../my-schedule", () => ({
  scheduleKey: ["mySchedule"],
  useMySchedule: () => ({ schedule: { data: day.schedule } }),
}));
vi.mock("./hooks/phone-location", () => ({ phoneLocation: { status: async () => "denied" } }));

async function openOffer(
  parts: Partial<OfferView> = {},
  routes: Parameters<typeof fakeRoutes>[0] = {},
) {
  const api = fakeRoutes({ getOffer: () => good({ offer: offer("c1", parts) }), ...routes });
  const page = await open(() => jsx(OfferScreen, { businessId: A, jobId: jobId("c1") }));
  /** The rows, their name and value in turn. */
  const facts = () => {
    const words = page.words();
    return words.slice(
      words.indexOf("Job"),
      words.findIndex((word) => word.includes("You see the")),
    );
  };
  return { page, api, facts };
}

beforeEach(async () => {
  await start("2026-12-22T15:41:00.000Z");
  seen.businesses = { [A]: TECH };
  day.schedule = schedule([]);
});
afterEach(async () => {
  await leave();
  vi.useRealTimers();
});

describe("the offer's page", () => {
  it("Given an open offer, then it says who it is from, the work, the time, the town and the money", async () => {
    const { page, facts } = await openOffer({
      priceCents: 52_000,
      keepCents: 18_200,
      keepPercent: 35,
    });

    expect(page.parts("TabPage")).toMatchObject([
      { title: "Can you take this?", subtitle: "From Key Pro" },
    ]);
    expect(facts()).toEqual([
      ...["Job", "Rekey"],
      ...["Time", "Today, 5:15 PM"],
      ...["Area", "Round Rock"],
      ...["Price told", "$520"],
      ...["You keep", "$182"],
    ]);
    expect(page.text()).toContain(
      "It fits your day. You see the street and the phone number after you take it.",
    );
  });

  it("Given no price and no town, then those rows are left out, and the tech's percent is said when it is known", async () => {
    const { facts } = await openOffer({
      scheduledAt: null,
      urgent: true,
      area: null,
      keepPercent: 35,
    });

    expect(facts()).toEqual([
      ...["Job", "Rekey"],
      ...["Time", "Now, Urgent"],
      ...["You keep", "35%"],
    ]);
  });

  it("Given they have a job then, then the page says so; given their day is not read, then it says nothing of it", async () => {
    day.schedule = schedule([scheduled("d1", "17:00")]);
    expect((await openOffer()).page.text()).toContain("You have another job at 5:00 PM.");
    await leave();
    day.schedule = undefined;
    const { page } = await openOffer();
    expect(page.text()).not.toMatch(/fits your day|another job/);
  });

  it.each([
    ["Take it", "I can't", "acceptOffer"],
    ["I can't", "Take it", "declineOffer"],
  ])(
    "Given %s is pressed, then only it works, and it is sent once",
    async (pressed, other, route) => {
      const { page, api } = await openOffer({}, { acceptOffer: never, declineOffer: never });

      await page.press(pressed);
      await page.press(other);

      expect(page.button(pressed)?.loading).toBe(true);
      expect(page.button(other)?.disabled).toBe(true);
      expect(api.asked(route)).toHaveLength(1);
    },
  );

  it("Given a refused press, then its words are red and the offer stays", async () => {
    const { page } = await openOffer({}, { acceptOffer: () => bad("internal_error", 500) });

    await page.press("Take it");

    expect(page.red()).toEqual(["Something went wrong on our side. Try again."]);
    expect(page.canPress("Take it")).toBe(true);
  });
});
