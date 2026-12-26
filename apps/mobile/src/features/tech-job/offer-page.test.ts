// Spec: agent-os/specs/2026-12-26-1600-phone-offer-pages-v4 (B642), "Offer page" and its line of "Permissions".
// The real page and its hooks run on the stand-in screen over a fake API. When an answer is sent, and
// when it is sent again: offer-press.test.ts.
import type { OfferView } from "@jovi/shared";
import { jsx } from "react/jsx-runtime";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  bad,
  fakeRoutes,
  good,
  held,
  leave,
  never,
  open,
  type Page,
  seen,
  settle,
  start,
} from "../../../test/screen.fake";
import { en } from "../../i18n/en";
import { A, jobId, offer, TECH } from "./fake-today";
import { OfferScreen } from "./screens/OfferScreen";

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
vi.mock("../auth", async () => ({
  ...(await (await import("../../../test/screen.fake")).auth()),
  refreshSession: async () => null,
  sessionStore: { state: () => ({ status: "loading" }), subscribe: () => () => undefined },
}));
vi.mock("../shell", async () => (await import("../../../test/screen.fake")).shell());
vi.mock("../my-schedule", () => ({ scheduleKey: ["mySchedule"] }));
const phone = vi.hoisted(() => ({ status: "denied", reads: 0 }));
vi.mock("./hooks/phone-location", () => ({
  phoneLocation: {
    status: async () => phone.status,
    current: async () => {
      phone.reads += 1;
      return { lat: 30.5, lng: -97.7 };
    },
  },
}));

const LOCKED = "Accept to see the address and phone number.";
const GONE = "This offer is no longer open";
const OFFLINE = "No connection. Try again when you're back online.";
const NO_ANSWER = en["common.noAnswer"];
const REFUSED = "Something went wrong on our side. Try again.";

/** The page over an API that holds this offer; a test puts its own answers in `routes`. */
async function openOffer(
  routes: Parameters<typeof fakeRoutes>[0] = {},
  parts: Partial<OfferView> = {},
) {
  const api = fakeRoutes({ getOffer: () => good({ offer: offer("c1", parts) }), ...routes });
  const page = await open(() => jsx(OfferScreen, { businessId: A, jobId: jobId("c1") }));
  return { page, api };
}
const isBefore = (page: Page, first: string, second: string) => {
  const words = page.words();
  return words.includes(first) && words.indexOf(first) < words.indexOf(second);
};

beforeEach(async () => {
  await start("2026-12-22T15:41:00.000Z");
  seen.businesses = { [A]: TECH };
  Object.assign(phone, { status: "denied", reads: 0 });
});
afterEach(async () => {
  await leave();
  vi.useRealTimers();
});

describe("Offer page", () => {
  // Spec: agent-os/specs/2026-12-26-2300-location-per-tech (B802)
  it("Given the business turned location on and the tech said yes, then the page says how far; given it is off, then nothing is read or sent", async () => {
    phone.status = "granted";
    seen.kept.set(`jovi.location.${seen.userId}.${A}`, "yes.0");
    const measure = { measureOfferDistance: () => good({ miles: 2.4 }) };
    const seenAs: [number, number, boolean][] = [];
    for (const locationOn of [true, false]) {
      seen.names = [{ id: A, name: "Key Pro", locationOn }];
      phone.reads = 0;
      const { page, api } = await openOffer(measure);
      const asked = api.asked("measureOfferDistance").length;
      seenAs.push([phone.reads, asked, page.text().includes("2.4 mi")]);
      await leave();
    }

    expect(seenAs).toEqual([
      [1, 1, true],
      [0, 0, false],
    ]);
  });

  it('Given an open offer, then the page shows Job offer, the job type as its heading, its line and "Accept to see the address and phone number.", with Pass and Accept job, all from v4 parts', async () => {
    const { page } = await openOffer({}, { scheduledAt: null, urgent: true });

    const words = page.words();
    const heading = page
      .all()
      .find(({ props }) => props.role === "heading" || props.accessibilityRole === "header");

    expect(words).toEqual(
      expect.arrayContaining(["Job offer", "Rekey", "Urgent · Round Rock · Now", LOCKED]),
    );
    expect(heading?.kids).toEqual(["Rekey"]);
    expect(page.red()).toEqual(["Urgent · Round Rock · Now"]);
    expect([page.canPress("Pass"), page.canPress("Accept job")]).toEqual([true, true]);
    expect(page.oldKit()).toEqual([]);
    expect(page.parts("Card")).toHaveLength(1);
  });

  it.each([
    ["Accept job", "Pass", "acceptOffer"],
    ["Pass", "Accept job", "declineOffer"],
  ])(
    "Given an open offer, when %s is pressed, then only it shows the spinner and %s can't be pressed",
    async (pressed, other, route) => {
      const { page, api } = await openOffer({ acceptOffer: never, declineOffer: never });

      await page.press(pressed);
      await page.press(other);
      await page.press(pressed);

      expect(page.button(pressed)?.loading).toBe(true);
      expect(page.button(other)?.loading).toBeFalsy();
      expect(page.button(other)?.disabled).toBe(true);
      expect(api.asked(route)).toHaveLength(1);
      expect([...api.asked("acceptOffer"), ...api.asked("declineOffer")]).toHaveLength(1);
    },
  );

  it.each([
    ["no network, Accept job", "Accept job", bad("service_unavailable"), NO_ANSWER],
    ["no network, Pass", "Pass", bad("service_unavailable"), OFFLINE],
    ["a refused Accept job", "Accept job", bad("internal_error", 500), REFUSED],
    ["a refused Pass", "Pass", bad("internal_error", 500), REFUSED],
  ])(
    "Given no network or a refused press, then its words show in red over the buttons and the offer stays (%s)",
    async (_what, button, answer, words) => {
      const { page } = await openOffer({ acceptOffer: () => answer, declineOffer: () => answer });

      await page.press(button);

      expect(page.red()).toEqual([words]);
      expect(isBefore(page, words, "Pass")).toBe(true);
      expect(isBefore(page, words, "Accept job")).toBe(true);
      expect(page.words()).toContain("Rekey");
      expect(
        [page.button("Pass"), page.button("Accept job")].map((one) => one?.disabled),
      ).not.toContain(true);
    },
  );

  it('Given a taken offer, then "Job taken" and its line show; Back to Today opens Today', async () => {
    const { page } = await openOffer({ acceptOffer: () => bad("job_taken", 409) });
    await page.press("Accept job");

    const words = page.words();
    await page.press("Back to Today");

    expect(words).toEqual(["Job taken", "Someone else accepted this job first.", "Back to Today"]);
    expect(seen.router.replace).toHaveBeenCalledWith("/today");
    expect(page.oldKit()).toEqual([]);
    expect(page.parts("Card")).toHaveLength(1);
  });

  it.each([
    ["the API holds none", { getOffer: () => bad("not_found", 404) }, null],
    [
      "it was answered",
      { getOffer: () => good({ offer: offer("c1", { state: "gone" as never }) }) },
      null,
    ],
    ["it went before the press", { acceptOffer: () => bad("not_found", 404) }, "Accept job"],
  ])(
    'Given an offer that is gone, then "This offer is no longer open" shows; Back to Today opens Today (%s)',
    async (_what, routes, press) => {
      const { page } = await openOffer(routes);
      if (press) await page.press(press);

      const words = page.words();
      await page.press("Back to Today");

      expect(words).toEqual([GONE, "Back to Today"]);
      expect(seen.router.replace).toHaveBeenCalledWith("/today");
      expect(page.oldKit()).toEqual([]);
    },
  );

  it("Given the offer is loading, then its words show, not in red, with nothing to press", async () => {
    const { page } = await openOffer({ getOffer: never });

    expect(page.words()).toEqual(["Loading…"]);
    expect(page.red()).toEqual([]);
    expect(page.has("ReadNote")).toBe(true);
  });

  it.each([
    ["failed", bad("internal_error", 500), "We couldn't load this job.", true],
    ["no connection", bad("service_unavailable"), OFFLINE, false],
  ])(
    'Given the offer has %s, then its words show, only "failed" in red, with Try again, which asks again',
    async (_what, answer, words, isRed) => {
      const { page, api } = await openOffer({ getOffer: () => answer });
      // The read tries once more by itself.
      await settle(5_000);
      const shown = page.words();
      const red = page.red();
      const kit = page.oldKit();
      const before = api.asked("getOffer").length;
      const again = held();
      api.routes.getOffer = again.route;

      await page.press("Try again");
      const after = api.asked("getOffer").length;
      again.answer(good({ offer: offer("c1") }));
      await settle();

      expect(shown).toContain(words);
      expect(red).toEqual(isRed ? [words] : []);
      expect(kit).toEqual([]);
      expect(after).toBe(before + 1);
      expect(page.words()).toContain("Rekey");
    },
  );
});

describe("Permissions", () => {
  it("Given an open offer, then no address, phone, customer name or price is on the page before Accept, as before", async () => {
    const more = {
      address: "12 Oak St",
      customer: { name: "Sarah Miller", phone: "+15125550101" },
      quotedPriceCents: 18_500,
    };

    const { page } = await openOffer({}, more as Partial<OfferView>);

    expect(page.words()).toContain("Rekey");
    expect(page.text()).not.toMatch(/Oak|Sarah|Miller|5550101|555-0101|185/);
  });
});
