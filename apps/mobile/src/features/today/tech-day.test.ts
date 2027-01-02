// Spec: agent-os/specs/2026-12-28-1400-servlex-look (Today, the tech, B900): the page itself, with the real offers and
// schedule parts on the stand-in. Their words: ../tech-job/tech-day.test.ts, offer-look.test.ts, offer-rail.test.ts.
import type { RailCard } from "@jovi/ui";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  bad,
  fakeRoutes,
  good,
  held,
  leave,
  open,
  seen,
  settle,
  start,
} from "../../../test/screen.fake";
import { TodayPage } from "./screens/TodayPage";

vi.mock("react", async () => (await import("../../../test/screen.fake")).react());
vi.mock("react-native", async () => (await import("../../../test/screen.fake")).reactNative());
vi.mock("@jovi/ui", async () => (await import("../../../test/screen.fake")).ui());
vi.mock("@tanstack/react-query", async () =>
  (await import("../../../test/screen.fake")).reactQuery(),
);
vi.mock("expo-router", async () => (await import("../../../test/screen.fake")).expoRouter());
vi.mock("react-native-safe-area-context", async () =>
  (await import("../../../test/screen.fake")).safeArea(),
);
vi.mock("expo-crypto", async () => (await import("../../../test/screen.fake")).expoCrypto());
vi.mock("../auth", async () => (await import("../../../test/screen.fake")).auth());
vi.mock("../shell", async () => ({
  ...(await (await import("../../../test/screen.fake")).shell()),
  AboveTabBar: ({ children }: { children: unknown }) => children,
  BusinessesLeftOutNotice: () => null,
  useBusinessNames: () => undefined,
  onAccountWipe: () => () => undefined,
}));
vi.mock("../appearance", () => ({ useIsNewLook: () => true, useDayOnPage: () => undefined }));
vi.mock("../brand", () => ({ Mascot: () => "Bax" }));
vi.mock("../me", () => ({ useMyName: () => "Mike Ross" }));
vi.mock("../insights", () => ({ useEarnedToday: () => ({ earningsCents: 0, jobs: [] }) }));
vi.mock("../map-apps", () => ({ openDirections: vi.fn() }));
vi.mock("../new-job", () => ({ UnfinishedJobs: () => null }));
vi.mock("../do-now", () => ({ DoNowDialog: () => "Do it now?", nowJob: () => ({ id: "now" }) }));
vi.mock("../thanks", () => ({ MyThanks: () => null }));
vi.mock("../notifications", () => ({
  NotificationsBell: () => null,
  useAskAfterJoining: () => undefined,
}));
vi.mock("../team", () => ({
  PendingJoin: () => null,
  usePendingJoin: () => ({ isOpen: false }),
}));
vi.mock("../board", async () => ({
  ...(await vi.importActual<object>("../board/components/DaySteps")),
  ...(await vi.importActual<object>("../board/components/QuietCard")),
  ...(await vi.importActual<object>("../board/day-look")),
  boardBusinesses: () => [],
}));
vi.mock("../my-schedule/hooks/phone-reads", () => ({ readSavedJobWork: async () => null }));
vi.mock("../my-schedule", async () => ({
  ...(await vi.importActual<object>("../my-schedule/hooks/use-works")),
  ...(await vi.importActual<object>("../my-schedule/schedule-read")),
  hasScheduleRow: () => true,
  MyScheduleRow: () => null,
  useMySchedule: () => read.schedule,
}));
vi.mock("../tech-job/hooks/use-close-outbox", () => ({ useCloseOutbox: () => ({ items: [] }) }));
vi.mock("../tech-job/hooks/phone-location", () => ({
  phoneLocation: { status: async () => "denied" },
}));
vi.mock("../tech-job", async () => ({
  ...(await vi.importActual<object>("../tech-job/components/OffersToTake")),
  ...(await vi.importActual<object>("../tech-job/components/NotTaking")),
  ...(await vi.importActual<object>("../tech-job/hooks/use-offer-rail")),
  ...(await vi.importActual<object>("../tech-job/hooks/use-taking-jobs")),
  ...(await vi.importActual<object>("../tech-job/hooks/use-tech-day")),
  ...(await vi.importActual<object>("../tech-job/offer")),
  ...(await vi.importActual<object>("../tech-job/tech-day")),
  OutboxBar: () => null,
  // The move itself: ../tech-job/job-moves.test.ts.
  useJobMoves: () => ({ move: read.move, movingId: null, view: null }),
  useWaitingJobs: () => new Set(),
}));
vi.mock("./screens/OwnerDayScreen", () => ({ OwnerDayScreen: () => null }));
vi.mock("./screens/TodayScreen", () => ({ TodayScreen: () => "Today as it was" }));

// 9:41 AM, Tuesday Dec 22 2026 in Chicago.
const { A, at, NOW, offer, schedule, scheduled, TECH } = await import("../../../test/today.fake");
const read = vi.hoisted(() => ({ schedule: {} as unknown, move: vi.fn() }));
const plan = (jobs: ReturnType<typeof scheduled>[], state = "ready") => ({
  schedule: { data: schedule(jobs), readAt: NOW, refetch: () => undefined },
  earlier: [],
  state,
});
const early = offer("c1", { scheduledAt: at("14:15") });
const late = offer("c2", { scheduledAt: at("16:00") });

let available: boolean;
let routes: ReturnType<typeof fakeRoutes>;
beforeEach(async () => {
  await start(NOW.toISOString());
  seen.businesses = { [A]: TECH };
  seen.offline = false;
  available = true;
  read.schedule = plan([]);
  routes = fakeRoutes({
    getAvailability: () => good({ availability: { available } }),
    listMyOffers: () => good({ offers: [late, early] }),
    acceptOffer: () => good({ job: {}, customer: { name: "Maria", phone: "+15125550101" } }),
    declineOffer: () => good(undefined),
    undoAccept: () => good({ offer: early }),
    getOffer: () => good({ offer: { ...early, state: "taken" } }),
  });
});
afterEach(async () => {
  await leave();
  vi.useRealTimers();
});

type Page = Awaited<ReturnType<typeof open>>;
const cards = (page: Page) => (page.parts("OfferRail")[0]?.cards ?? []) as RailCard[];
const cardAt = (page: Page, index: number) => {
  const card = cards(page)[index];
  if (!card) throw new Error(`no offer ${index}: ${page.text()}`);
  return card;
};

describe("a tech's Today in the new look", () => {
  it("Given two offers, then both are side by side, the soonest first, and Bax is not there", async () => {
    const page = await open(TodayPage);
    expect(cards(page).map(({ title }) => title)).toEqual(["2:15 PM, rekey", "4:00 PM, rekey"]);
    expect(page.parts("OfferRail")[0]?.title).toBe("Can you take these?");
    expect(page.words()).not.toContain("Bax");
  });

  it("Given Take it, then the toast has Undo, and Undo brings the offer back", async () => {
    const page = await open(TodayPage);
    cardAt(page, 0).yes.onPress();
    await settle();
    expect(page.words()).toContain("2:15 PM is yours");
    expect(cards(page)).toHaveLength(1);
    await page.press("Undo");
    expect(routes.asked("undoAccept")).toHaveLength(1);
    expect(cards(page)).toHaveLength(2);
  });

  it("Given someone else was first, then the card says Taken with OK, and OK takes it away", async () => {
    routes.routes.acceptOffer = () => bad("job_taken", 409);
    const page = await open(TodayPage);
    cardAt(page, 0).yes.onPress();
    await settle();
    const { taken } = cardAt(page, 0);
    expect(taken).toMatchObject({ word: "Taken", line: "Someone else said yes first." });
    taken?.ok?.onPress();
    await settle();
    expect(cards(page)).toHaveLength(1);
  });

  it("Given a job at that time, then the offer says so and the button says Take both", async () => {
    read.schedule = plan([scheduled("d1", "14:00")]);
    const card = cardAt(await open(TodayPage), 0);
    expect(card.note).toEqual({ text: "You have another job at 2:00 PM", isWarning: true });
    expect(card.yes.label).toBe("Take both");
  });

  it("Given no connection, then no offers, and a sentence says why", async () => {
    seen.offline = true;
    const page = await open(TodayPage);
    expect(cards(page)).toEqual([]);
    expect(page.parts("JobRow")[0]).toMatchObject({
      title: "No new offers now",
      line: "They show when you're online.",
    });
    expect(page.words()).not.toContain("Bax");
  });

  it("Given they take no jobs now, then no offers, a row says why and opens the settings, where the switch is, and no jobs are ahead (B997)", async () => {
    available = false;
    const page = await open(TodayPage);
    expect(cards(page)).toEqual([]);
    expect(page.words()).toContain("No jobs ahead");
    await page.press("You're not taking jobs");
    expect(seen.router.push).toHaveBeenCalledWith("/me");
    expect(page.words()).toContain("Bax");
  });

  it("Given nothing to do and no offers, then the small card; while offers are read, not yet", async () => {
    const answer = held();
    routes.routes.listMyOffers = answer.route;
    const page = await open(TodayPage);
    expect(page.words()).not.toContain("Bax");
    answer.answer(good({ offers: [] }));
    await settle();
    expect(page.words()).toContain("Ready for the next call");
    expect(page.words()).toContain("Bax");
  });

  it("Given the schedule can't be read, then it says so in the day's place", async () => {
    read.schedule = {
      schedule: { data: undefined, readAt: NOW, refetch: () => undefined },
      earlier: undefined,
      state: "failed",
    };
    expect((await open(TodayPage)).words()).toContain("We couldn't load your jobs.");
  });

  it("Given a job of today, then a swipe sets off to it, and the hint shows once under the first jobs", async () => {
    const job = scheduled("d1", "14:00");
    read.schedule = plan([job]);
    const page = await open(TodayPage);

    const row = page.parts("JobRow").find(({ title }) => title === job.address.split(", ")[0]);
    const forward = row?.forward as { label: string; onPress: () => void } | undefined;
    expect(forward?.label).toBe("On my way");
    forward?.onPress();
    expect(read.move).toHaveBeenCalledWith(
      expect.objectContaining({ jobId: job.id, to: "on_the_way", address: job.address }),
    );
    expect(page.parts("SwipeHint")).toHaveLength(1);
    expect(page.parts("SwipeHint")[0]?.words).toBe("Swipe a job for calls and directions");
    const onSwiped = row?.onSwiped as (() => void) | undefined;
    onSwiped?.();
    await settle();
    expect(page.has("SwipeHint")).toBe(false);
  });
});
