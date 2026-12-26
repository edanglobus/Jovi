// Spec: agent-os/specs/2026-12-24-0400-phone-business-settings (B476), acceptance.md "Google reviews" and
// "Settle-up day and time zone".
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mount, router } from "../../../testing/fake-react";
import {
  A,
  asked,
  bodies,
  details,
  failure,
  hold,
  NOW,
  PLACE,
  place,
  reset,
  world,
} from "./fake-business";
import { useBusiness } from "./hooks/use-business";
import { useBusinessEdit } from "./hooks/use-edit";
import { useSettleUpSave } from "./hooks/use-settle-up-day";
import { settleUpSheet } from "./settle-up-day";

vi.mock("react", async () => (await import("../../../testing/fake-react")).react);
vi.mock("@tanstack/react-query", async (real) =>
  (await import("../../../testing/fake-react")).reactQuery(await real()),
);
vi.mock("expo-router", async () => (await import("../../../testing/fake-react")).expoRouter);
vi.mock("expo-crypto", async () => (await import("./fake-business")).crypto);
vi.mock("../auth", async () => (await import("./fake-business")).auth);
vi.mock("../shell", async () => (await import("./fake-business")).shell);
// Team's read comes through the team door, which also exports screens: only its plain parts here.
vi.mock("../team", async () => ({
  ...(await vi.importActual<object>("../team/team")),
  ...(await vi.importActual<object>("../team/hooks/use-team")),
}));

beforeEach(() => {
  vi.useFakeTimers({ now: NOW });
  router.back.mockClear();
  reset();
});
afterEach(() => {
  vi.useRealTimers();
});

async function open(part: "reviews" | "tax" | "time-zone") {
  const screen = await mount(() => useBusinessEdit(A, part));
  const ready = () => {
    const { view } = screen.current;
    if (view.kind !== "ready") throw new Error(`the page is ${view.kind}`);
    return view as typeof view & {
      cards: { placeId: string; name: string; picked: boolean }[];
      searchLine: string | null;
      keepers: { name: string; line: string; picked: boolean }[];
      zones: { timeZone: string; picked: boolean }[];
    };
  };
  return {
    ...screen,
    /** The last render, not the one at open. */
    get current() {
      return screen.current;
    },
    ready,
    async type(values: Record<string, unknown>, ms = 0) {
      screen.current.set(values as never);
      await screen.settle(ms);
    },
    async save() {
      void screen.current.save();
      await screen.settle();
    },
  };
}
const searches = () => bodies("suggestBusinessPlaces");
const names = (cards: { name: string }[]) => cards.map((one) => one.name);
const noPlace = () => {
  world.data.details[A] = details(A, { googlePlace: null });
};

describe("Google reviews", () => {
  it("Given 3 characters or more, when 300 ms pass, then one search is asked with this opening's session token and up to 5 places show, plus the picked one when it is not among them; below 3 characters none is asked and old places go", async () => {
    noPlace();
    const page = await open("reviews");

    await page.type({ search: "Bri" }, 100);
    await page.type({ search: "Brig" }, 100);
    const early = searches().length;
    await page.settle(300);
    const found = names(page.ready().cards);
    await page.type({ search: "Bright" }, 400);
    await page.type({ search: "Br" }, 400);

    expect(early).toBe(0);
    expect(found).toEqual(["Place 1", "Place 2", "Place 3", "Place 4", "Place 5"]);
    expect(searches().map((body) => body?.text)).toEqual(["Brig", "Bright"]);
    const tokens = searches().map((body) => body?.sessionToken);
    expect(tokens[0]).toEqual(expect.any(String));
    expect(tokens[1]).toBe(tokens[0]);
    expect(page.ready().cards).toEqual([]);

    const again = await open("reviews");
    await again.type({ search: "Bright" }, 400);
    expect(searches().at(-1)?.sessionToken).not.toBe(tokens[0]);

    reset();
    const picked = await open("reviews");
    await picked.type({ search: "Bright" }, 400);
    expect(names(picked.ready().cards)).toEqual([PLACE.name, ...found]);
  });

  it("Given a slow answer to an older text, then it does not show", async () => {
    noPlace();
    const page = await open("reviews");
    world.data.places = [place(1)];
    const release = hold("suggestBusinessPlaces");
    await page.type({ search: "Old text" }, 400);
    delete world.holds.suggestBusinessPlaces;
    world.data.places = [place(2)];
    await page.type({ search: "New text" }, 400);
    world.data.places = [place(1)];

    release();
    await page.settle(10);

    expect(asked("suggestBusinessPlaces")).toHaveLength(2);
    expect(page.ready().cards.map((one) => one.placeId)).toEqual([place(2).placeId]);
  });

  it("Given a place is picked and saved, then only `{ googlePlace }` is sent; given Remove and Save, then `{ googlePlace: null }`", async () => {
    noPlace();
    const page = await open("reviews");
    await page.type({ search: "Place" }, 400);
    await page.type({ googlePlace: place(2) });
    await page.save();
    const picked = bodies("updateBusinessDetails");
    reset();
    const other = await open("reviews");
    await other.type({ googlePlace: null });

    await other.save();

    expect(picked).toEqual([{ googlePlace: place(2) }]);
    expect(bodies("updateBusinessDetails")).toEqual([{ googlePlace: null }]);
    expect(router.back).toHaveBeenCalledTimes(2);
  });

  it("Given a saved place, when the page opens, then it is picked and nothing is searched", async () => {
    const page = await open("reviews");

    await page.settle(1000);

    expect(page.ready().cards).toEqual([expect.objectContaining({ ...PLACE, picked: true })]);
    expect(searches()).toEqual([]);
  });

  it("Given the search finds nothing, answers 503 or answers 429, then its own line shows", async () => {
    const lines: (string | null)[] = [];
    const answers = [null, failure(503, "maps_unavailable"), failure(429, "rate_limited")];

    for (const answer of answers) {
      reset();
      noPlace();
      world.data.places = [];
      if (answer) world.answers.suggestBusinessPlaces = answer;
      const page = await open("reviews");
      await page.type({ search: "Bright" }, 400);
      lines.push(page.ready().searchLine);
    }

    expect(lines).toEqual([
      "No business found. Try the name and city.",
      "Google search is not available now. Try again later.",
      "Too many searches. Wait a minute and try again.",
    ]);
  });
});

describe("Settle-up day and time zone", () => {
  const US = [
    "America/New_York",
    "America/Chicago",
    "America/Denver",
    "America/Phoenix",
    "America/Los_Angeles",
    "America/Anchorage",
    "Pacific/Honolulu",
  ];

  it("Given the Settle-up day sheet, then its days, preview, words and save are as today, and the row shows the saved day", async () => {
    const screen = await mount(() => ({ page: useBusiness(A), day: useSettleUpSave(A, 5) }));
    const sheet = settleUpSheet({
      saved: details(A).settleUp,
      picked: 1,
      timeZone: "America/Chicago",
      now: NOW,
    });
    screen.current.day.pick(1);
    await screen.settle();

    void screen.current.day.save();
    await screen.settle();

    expect(sheet.title).toBe("Settle-up day");
    expect(sheet.days.map((one) => one.weekday)).toEqual([1, 2, 3, 4, 5, 6, 0]);
    expect(sheet.summary.closesOn).toBe("Mon, Dec 28");
    expect(bodies("updateBusinessDetails")).toEqual([{ settleUpWeekday: 1 }]);
    const { view } = screen.current.page;
    const rows = view.kind === "ready" ? view.parts.flatMap((part) => part.rows) : [];
    expect(rows.find((one) => one.label === "Settle-up day")?.value).toBe("Monday");
  });

  it("Given the Time zone page, then the seven US zones show with the saved one picked; given a saved zone that is not one of them, then it is in the list too", async () => {
    const page = await open("time-zone");
    const usual = page.ready().zones;
    reset();
    world.data.details[A] = details(A, { timeZone: "Europe/London" });

    const other = (await open("time-zone")).ready().zones;

    expect(usual.map((one) => one.timeZone)).toEqual(US);
    expect(usual.filter((one) => one.picked).map((one) => one.timeZone)).toEqual([
      "America/Chicago",
    ]);
    expect(other.map((one) => one.timeZone)).toEqual([...US, "Europe/London"]);
    expect(other.filter((one) => one.picked).map((one) => one.timeZone)).toEqual(["Europe/London"]);
  });

  it("Given another zone is picked and saved, then only `{ timeZone }` is sent", async () => {
    const page = await open("time-zone");
    await page.type({ timeZone: "America/Denver" });

    await page.save();

    expect(bodies("updateBusinessDetails")).toEqual([{ timeZone: "America/Denver" }]);
    expect(router.back).toHaveBeenCalledTimes(1);
  });
});

// Spec: agent-os/specs/2026-12-26-0900-tax-on-top, "Phone" (B720)
describe("Who keeps the tax", () => {
  const picked = (keepers: { name: string; picked: boolean }[]) =>
    keepers.filter((one) => one.picked).map((one) => one.name);

  it("Given nothing was chosen, then The business is picked, and each choice says what it does", async () => {
    const page = await open("tax");

    expect(page.ready().keepers.map(({ name, line }) => [name, line])).toEqual([
      ["The business", "The tech's share is only of the price."],
      ["Split like the price", "The tech's percent counts for the tax too."],
    ]);
    expect(picked(page.ready().keepers)).toEqual(["The business"]);
  });

  it("Given the owner picks Split like the price and saves, then only that is sent and the business page says it", async () => {
    const page = await open("tax");
    await page.type({ techSharesTax: true });
    await page.save();
    const business = await mount(() => useBusiness(A));
    const { view } = business.current;
    const rows = view.kind === "ready" ? view.parts.flatMap((part) => part.rows) : [];

    expect(bodies("updateBusinessDetails")).toEqual([{ techSharesTax: true }]);
    expect(router.back).toHaveBeenCalledTimes(1);
    expect(rows.find((one) => one.label === "Who keeps the tax")?.value).toBe(
      "Split like the price",
    );
  });
});
