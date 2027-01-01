// Spec: agent-os/specs/2026-12-26-1600-phone-offer-pages-v4 (B642), "Today's notices": changes the API refused or
// this phone can't read, and the two reads of Today that failed. The real parts run on the stand-in screen.
// The words: not-sent.test.ts, broken-saved.test.ts, tech-today.test.ts. The line after a hand-back:
// hand-back-page.test.ts.
import { jsx } from "react/jsx-runtime";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { bad, fakeRoutes, good, leave, open, seen, settle, start } from "../../../test/screen.fake";
import { A, offer, savedClose, savedMove, scheduled, TECH } from "../../../test/today.fake";
import type { SavedAction } from "./close-outbox";
import { NextJob } from "./components/NextJobCard";
import { OfferCards } from "./components/OfferCards";
import { OutboxBar } from "./components/OutboxBar";
import { useTodayOffers } from "./hooks/use-today-offers";
import { scheduleProblem } from "./tech-today";

/** What is saved on this phone; its list drops one, or all it can't read. */
const saved = vi.hoisted(() => ({ items: [] as SavedAction[], broken: 0, rounds: 0 }));

const look = vi.hoisted(() => ({ isNew: false }));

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
vi.mock("expo-crypto", async () => (await import("../../../test/screen.fake")).expoCrypto());
// No session in the store: a refused call is not sent again with a new token (offer-press.test.ts).
vi.mock("../auth", async () => ({
  ...(await (await import("../../../test/screen.fake")).auth()),
  refreshSession: async () => null,
  sessionStore: { state: () => ({ status: "loading" }), subscribe: () => () => undefined },
}));
vi.mock("../shell", async () => (await import("../../../test/screen.fake")).shell());
vi.mock("../appearance", () => ({ useIsNewLook: () => look.isNew }));
vi.mock("../my-schedule", () => ({ scheduleKey: ["mySchedule"] }));
vi.mock("./hooks/phone-location", () => ({ phoneLocation: { status: async () => "denied" } }));
vi.mock("./hooks/use-close-outbox", () => ({
  sendRound: () => {
    saved.rounds += 1;
  },
  useCloseOutbox: () => ({
    items: saved.items,
    broken: saved.broken,
    ready: true,
    outbox: {
      device: null,
      remove: async (key: string) => {
        saved.items = saved.items.filter((one) => one.key !== key);
      },
      tryAgain: async (keys: readonly string[]) => {
        saved.items = saved.items.map((one) =>
          keys.includes(one.key) ? { ...one, notSent: null } : one,
        );
      },
      dropBroken: async () => {
        saved.broken = 0;
      },
    },
  }),
}));

const refused = { code: "job_tech_changed", message: "" };
const MOVE = "A saved status update (Arrived) was not sent: This job is no longer yours.";
const CLOSE = /^A saved close \(.*\) was not sent: This job is no longer yours\.$/;
const BROKEN =
  "2 saved changes on this phone can't be read, so they were not sent. Check your open jobs.";

const Offers = () => jsx(OfferCards, { offers: useTodayOffers(true) });

beforeEach(async () => {
  await start("2026-12-22T15:41:00.000Z");
  seen.businesses = { [A]: TECH };
  saved.items = [];
  saved.broken = 0;
  saved.rounds = 0;
  look.isNew = false;
});
afterEach(async () => {
  await leave();
  vi.useRealTimers();
});

describe("Today's notices", () => {
  it("Given saved changes the API refused, then each has a row with its reason and Dismiss in one card read as an alert, and Dismiss takes only that one away", async () => {
    saved.items = [
      { ...savedMove(scheduled("c1", "10:30"), "arrived"), notSent: refused },
      { ...savedClose(scheduled("c2", "13:30")), notSent: refused },
      savedMove(scheduled("c3", "15:00"), "arrived"),
    ];
    const page = await open(OutboxBar);
    const rows = page.parts("ListRow").length;
    const { words, alerts } = { words: page.words(), alerts: page.alerts() };
    const kit = page.oldKit();

    await page.pressIn(MOVE, "Dismiss");

    expect(rows).toBe(2);
    expect(words).toEqual([MOVE, "Dismiss", expect.stringMatching(CLOSE), "Dismiss"]);
    expect(alerts).toBe(1);
    expect(kit).toEqual([]);
    expect(page.words()).toEqual([expect.stringMatching(CLOSE), "Dismiss"]);
    expect(saved.items).toHaveLength(2);
  });

  it("Given the new look (B958), then what waits has a clock; a refused one says so, and can be sent again, or taken off this phone after a question", async () => {
    look.isNew = true;
    saved.items = [
      { ...savedMove(scheduled("c1", "10:30"), "arrived"), notSent: refused },
      savedClose(scheduled("c2", "13:30")),
    ];
    const page = await open(() => jsx(OutboxBar, {}));

    expect(page.parts("StepGroup")).toMatchObject([{ title: "Waits for a connection", end: "2" }]);
    expect(page.parts("JobRow")).toMatchObject([
      { title: "A job, canceled", end: { icon: "clock" } },
      { title: "A job, arrived", line: "Didn't go out" },
    ]);
    expect(page.words()).toContain("Don't log out until these are sent.");
    await page.press("Try again");
    expect(saved.items.every(({ notSent }) => notSent === null)).toBe(true);
    expect(saved.rounds).toBe(1);
  });

  it("Given the new look and only refused ones, then why, and a press asks before it leaves this phone", async () => {
    look.isNew = true;
    saved.items = [{ ...savedMove(scheduled("c1", "10:30"), "arrived"), notSent: refused }];
    const page = await open(() => jsx(OutboxBar, {}));

    expect(page.parts("StepGroup")).toMatchObject([{ title: "Didn't go out", color: "late" }]);
    expect(page.parts("JobRow")[0]?.line).toBe("This job is no longer yours.");
    const ask = page.parts("JobRow")[0]?.onPress as () => void;
    ask();
    await settle();
    await page.press("Delete it from this phone");
    expect(saved.items).toEqual([]);
  });

  it("Given changes this phone can't read, then one row says how many, and Dismiss drops them", async () => {
    saved.broken = 2;
    const page = await open(OutboxBar);
    const words = page.words();
    const alerts = page.alerts();

    await page.pressIn(BROKEN, "Dismiss");

    expect(words).toEqual([BROKEN, "Dismiss"]);
    expect(alerts).toBe(1);
    expect(saved.broken).toBe(0);
    expect(page.words()).toEqual([]);
  });

  it.each([
    ["internal_error", 500, "We couldn't load your job offers."],
    ["service_unavailable", undefined, "No connection. Offers show when you're back online."],
  ])(
    "Given offers can't be read, then their words and button show with no `StateCard`, and the button asks again (%s)",
    async (code, status, words) => {
      const api = fakeRoutes({ listMyOffers: () => bad(code, status) });
      const page = await open(Offers);
      const shown = page.words();
      const kit = page.oldKit();
      const before = api.asked("listMyOffers").length;
      api.routes.listMyOffers = () => good({ offers: [offer("c1")] });

      await page.press("Try again");

      expect(shown).toContain(words);
      expect(kit).toEqual([]);
      expect(api.asked("listMyOffers")).toHaveLength(before + 1);
      expect(page.words()).toContain("New offer");
    },
  );

  it.each(["failed", "offline"] as const)(
    "Given the schedule can't be read, then its words and button show with no `StateCard`, and the button asks again (%s)",
    async (state) => {
      const problem = scheduleProblem({ state, hasData: false });
      const refetch = vi.fn();
      const day = { schedule: undefined, earlier: [], day: undefined, problem, refetch };
      const page = await open(() => jsx(NextJob, day as unknown as Parameters<typeof NextJob>[0]));

      await page.press(problem?.action ?? "");

      expect(problem).not.toBeNull();
      expect(page.words()).toContain(problem?.title);
      expect(page.oldKit()).toEqual([]);
      expect(refetch).toHaveBeenCalledTimes(1);
    },
  );

  it("Given the schedule is still loading, then its words show with no `StateCard`", async () => {
    const day = {
      schedule: undefined,
      earlier: [],
      day: undefined,
      problem: null,
      refetch: vi.fn(),
    };

    const page = await open(() => jsx(NextJob, day as unknown as Parameters<typeof NextJob>[0]));

    expect(page.words()).toEqual(["Loading your jobs…"]);
    expect(page.oldKit()).toEqual([]);
  });
});
