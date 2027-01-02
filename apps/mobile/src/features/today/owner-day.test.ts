// Spec: agent-os/specs/2026-12-28-1400-servlex-look (Today, the owner, B899): the page itself, with the real board
// parts on the stand-in. Its words: ../board/day-look.test.ts.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  A,
  at,
  B,
  board,
  CARLOS,
  job,
  kevins,
  lindas,
  ME,
  NOW,
  OWNER,
  sarahs,
  TECH,
  tech,
} from "../../../test/board.fake";
import { leave, open, seen, settle, signInAs, start } from "../../../test/screen.fake";
import { TodayPage } from "./screens/TodayPage";

const LINE = "We tell you if one does before midnight.";
const read = vi.hoisted(() => ({
  boards: [] as { businessId: string; state: string; board: unknown; readAt: Date }[],
  offers: {
    count: 0,
    cards: [] as unknown[],
    problem: null,
    refetch: () => undefined,
    rail: { toast: () => null },
  },
  move: vi.fn(),
  newJob: vi.fn(),
  movingId: null as string | null,
  isNewLook: true,
  isFirstDay: false,
  onPage: [] as { jobs: unknown; hasMascot: boolean }[],
}));

vi.mock("react", async () => (await import("../../../test/screen.fake")).react());
vi.mock("react-native", async () => (await import("../../../test/screen.fake")).reactNative());
vi.mock("@jovi/ui", async () => (await import("../../../test/screen.fake")).ui());
vi.mock("@tanstack/react-query", async () =>
  (await import("../../../test/screen.fake")).reactQuery(),
);
vi.mock("expo-router", async () => (await import("../../../test/screen.fake")).expoRouter());
vi.mock("../auth", async () => (await import("../../../test/screen.fake")).auth());
vi.mock("../shell", async () => ({
  ...(await (await import("../../../test/screen.fake")).shell()),
  BusinessesLeftOutNotice: () => null,
  useBusinessNames: () => [
    { id: "0193b6a0-7c00-7000-8000-00000000000a", name: "Bright Home" },
    { id: "0193b6a0-7c00-7000-8000-00000000000b", name: "Lone Star" },
  ],
}));
vi.mock("../new-job", () => ({
  UnfinishedJobs: () => null,
  useNewJobAction: () => ({ creates: true, onPress: read.newJob }),
  useJustSent: () => null,
}));
vi.mock("../appearance", () => ({
  useIsNewLook: () => read.isNewLook,
  useDayOnPage: (day: { jobs: unknown; hasMascot: boolean }) => void read.onPage.push(day),
}));
vi.mock("../brand", async () => ({
  ...(await import("../../../test/screen.fake")).brand(),
  Mascot: () => "Bax",
}));
vi.mock("../board", async () => ({
  ...(await vi.importActual<object>("../board/day-look")),
  ...(await vi.importActual<object>("../board/components/DayBoard")),
  ...(await vi.importActual<object>("../board/components/QuietCard")),
  ...(await vi.importActual<object>("../board/components/DayHead")),
  boardBusinesses: () => read.boards.map(({ businessId }) => businessId),
  useBoards: () => read.boards,
  useMayShowGetStarted: () => read.isFirstDay,
  GetStartedCard: ({ welcome }: { welcome?: { name: string } }) =>
    welcome ? `Welcome, ${welcome.name}` : "First steps",
}));
vi.mock("../board/components/BoardJobActions", () => ({ BoardJobActions: () => null }));
vi.mock("./screens/TechDayScreen", () => ({ TechDayScreen: () => "A tech's day" }));
vi.mock("./screens/TodayScreen", () => ({ TodayScreen: () => "Today as it was" }));
vi.mock("./components/WorkElsewhere", () => ({ WorkElsewhere: () => "Next job elsewhere" }));
vi.mock("../do-now", async () => ({
  ...(await vi.importActual<object>("../do-now/now-job")),
  DoNowDialog: () => "Do it now?",
}));
vi.mock("../notifications", () => ({
  NotificationsBell: () => null,
  useAskAfterJoining: () => undefined,
}));
vi.mock("../my-schedule", () => ({
  hasScheduleRow: (businesses: object) => Object.keys(businesses).length > 0,
  MyScheduleRow: () => "My schedule",
}));
vi.mock("../me", () => ({ useMyName: () => "Noa Levi" }));
vi.mock("../search", async () => vi.importActual<object>("../search/components/FindButton"));
vi.mock("../thanks", () => ({ MyThanks: () => null }));
vi.mock("../team", () => ({
  PendingJoin: () => null,
  usePendingJoin: () => ({ isOpen: false }),
}));
vi.mock("../tech-job", () => ({
  acceptsJobs: () => true,
  jobRoute: () => null,
  OffersToTake: () => "Can you take this?",
  OfferToast: () => null,
  OutboxBar: () => null,
  NotTaking: () => null,
  useJobMoves: () => ({ move: read.move, movingId: read.movingId, view: null }),
  useWaitingJobs: () => new Set(),
  useTechDay: () => ({ day: undefined, earlier: undefined, problem: null, refetch: vi.fn() }),
  useOfferRail: () => read.offers,
  useTakingSwitches: () => [],
}));

const techs = [tech(CARLOS, "Carlos")];
const show = (parts: Parameters<typeof board>[0], businessId = A) => ({
  businessId,
  state: "ready",
  readAt: NOW,
  board: board({ techs, ...parts }),
  refetch: vi.fn(),
});

beforeEach(async () => {
  await start(NOW.toISOString());
  signInAs(ME);
  seen.businesses = { [A]: OWNER };
  read.boards = [show({ today: [kevins, lindas], openNow: [sarahs] })];
  read.offers = { ...read.offers, count: 0 };
  read.isNewLook = true;
  read.isFirstDay = false;
  read.onPage = [];
});
afterEach(async () => {
  await leave();
  vi.useRealTimers();
});

const tapTile = async (page: Awaited<ReturnType<typeof open>>, id: string) => {
  const [tiles] = page.parts("StepTiles");
  if (!tiles) throw new Error(`no tiles: ${page.text()}`);
  (tiles.onPress as (id: string) => void)(id);
  await settle();
};

describe("the owner's Today in the new look", () => {
  it("Given the look is off, or the person is in no business, then Today is as it was", async () => {
    read.isNewLook = false;
    expect((await open(TodayPage)).words()).toEqual(["Today as it was"]);
    await leave();
    read.isNewLook = true;
    read.boards = [];
    seen.businesses = {};
    expect((await open(TodayPage)).words()).toEqual(["Today as it was"]);
  });

  it("Given a tech who runs no business, then their own page", async () => {
    read.boards = [];
    seen.businesses = { [A]: TECH };
    expect((await open(TodayPage)).words()).toEqual(["A tech's day"]);
  });

  it("Given a day with jobs, then the date is the business's, the card leads, and Bax is not there", async () => {
    const page = await open(TodayPage);
    const words = page.words();

    expect(words[0]).toBe("Tuesday, December 22");
    expect(words.indexOf("1 job needs a tech")).toBeLessThan(words.indexOf("Booked"));
    expect(words.indexOf("Booked")).toBeLessThan(words.indexOf("Kevin Brooks"));
    expect(words).not.toContain("Bax");
    expect(words).not.toContain(LINE);
    expect(read.onPage.at(-1)).toEqual({ jobs: null, hasMascot: false });
  });

  it("Given a row and its button are pressed, then the job opens, and who can take it", async () => {
    const page = await open(TodayPage);

    await page.press("Linda Park");
    expect(seen.router.push).toHaveBeenLastCalledWith(
      expect.objectContaining({ params: expect.objectContaining({ jobId: lindas.id }) }),
    );
    await page.press("Assign");
    expect(seen.router.push).toHaveBeenLastCalledWith(
      expect.objectContaining({ pathname: "/who-takes-it/[jobId]" }),
    );
  });

  // Spec 2027-01-02-1030-built-like-the-pictures (B1041): their own old jobs are in My jobs already.
  it("Given an owner, then there is no My schedule row; given they also work for another business, then there is", async () => {
    expect((await open(TodayPage)).words()).not.toContain("My schedule");
    await leave();
    seen.businesses = { [A]: OWNER, [B]: TECH };
    expect((await open(TodayPage)).words()).toContain("My schedule");
  });

  // "Find on the phone" (B934)
  it("Given the search beside the bell is pressed, then Find opens", async () => {
    const page = await open(TodayPage);

    await page.press("Find");

    expect(seen.router.push).toHaveBeenLastCalledWith("/find");
  });

  it("Given a person who sees no jobs of others and no customers, then there is no search", async () => {
    seen.businesses = { [A]: ["job.accept"] };
    expect((await open(TodayPage)).canPress("Find")).toBe(false);
  });

  it("Given four jobs at one step, then three show, and the button shows the rest", async () => {
    const jobs = ["11", "12", "13", "14"].map((end, index) =>
      job(end, { customerName: `Customer ${index + 1}`, scheduledAt: at(`1${index + 2}:00`) }),
    );
    read.boards = [show({ today: jobs })];
    const page = await open(TodayPage);

    expect(page.parts("JobRow")).toHaveLength(3);
    await page.press("Show 1 more");
    expect(page.words()).toContain("Customer 4");
    expect(page.canPress("Show 1 more")).toBe(false);
  });

  it("Given a tile is pressed, then only its jobs show; pressed again, all of them", async () => {
    const page = await open(TodayPage);
    const tap = (id: string) => tapTile(page, id);

    await tap("underWay");
    expect(page.words()).not.toContain("Linda Park");
    await tap("done");
    // The mascot stands in the page now, so the picture behind it never has him too.
    expect(page.words()).toEqual(expect.arrayContaining(["No jobs done yet", "Bax"]));
    expect(read.onPage.at(-1)?.hasMascot).toBe(true);
    await tap("done");
    expect(page.words()).toContain("Linda Park");
    expect(page.words()).not.toContain("Bax");
    expect(read.onPage.at(-1)?.hasMascot).toBe(false);
  });
});

describe("no jobs ahead", () => {
  const done = job("d1", { status: "done", amountCents: 24_000 });

  it("Given all is done before midnight, then Bax stands there with the day's numbers", async () => {
    read.boards = [show({ closed: [done], totals: { ...board().totals, jobs: 1, done: 1 } })];
    const page = await open(TodayPage);

    expect(page.words()).toEqual(
      expect.arrayContaining(["New ones can still come in", LINE, "Bax", "Booked"]),
    );
    expect(read.onPage.at(-1)?.hasMascot).toBe(true);

    // A pressed count of 0 says its own words in the same card, so Bax is there once.
    await tapTile(page, "comingUp");
    expect(page.words()).toContain("No jobs coming up today");
    expect(page.words()).not.toContain("New ones can still come in");
    expect(page.words().filter((word) => word === "Bax")).toHaveLength(1);
  });

  it("Given an offer waits for an answer, then he is not there too early", async () => {
    seen.businesses = { [A]: [...OWNER, ...TECH] };
    read.boards = [show({ closed: [done] })];
    read.offers = { ...read.offers, count: 1 };
    expect((await open(TodayPage)).words()).not.toContain("Bax");
  });

  // Spec: agent-os/specs/2027-01-02-0000-iphone-test-notes (B1004)
  it("Given tax, then what is left can be turned into the amount with it", async () => {
    const day = show({});
    const board = day.board as { totals: object };
    const totals = { ...board.totals, leftCents: 24_300, leftWithTaxCents: 27_638 };
    read.boards = [{ ...day, board: { ...board, totals } }];

    const numbers = (await open(TodayPage)).parts("DayNumbers")[0]?.items;

    expect(numbers).toContainEqual(
      expect.objectContaining({
        value: "$243",
        other: expect.objectContaining({ label: "Left, with tax", value: "$276.38" }),
      }),
    );
  });

  it("Given not one job today (B958), then the blue card, every step and $0 stay, and a small card says when tomorrow starts; only the plus adds a job", async () => {
    const tomorrow = job("t1", { status: "accepted", scheduledAt: "2026-12-23T14:30:00.000Z" });
    read.boards = [show({ comingUp: { jobs: [tomorrow], count: 1 } })];
    const page = await open(TodayPage);

    expect(page.parts("DayCard")).toMatchObject([
      { title: "No jobs today", line: "Press + when a customer calls." },
    ]);
    expect(page.parts("StepTiles")[0]?.tiles).toMatchObject(Array(4).fill({ count: 0 }));
    expect(page.parts("DayNumbers")[0]?.items).toContainEqual({ label: "Booked", value: "$0" });
    expect(page.words()).toEqual(
      expect.arrayContaining([
        "Ready for the next call",
        "Tomorrow starts at 8:30\u00a0AM.",
        "Bax",
        "Tomorrow",
      ]),
    );
    expect(page.words()).not.toContain("Add a job for today");
    await leave();

    read.boards = [show({})];
    expect((await open(TodayPage)).words()).toContain("The day is free.");
  });

  it("Given a new owner with no job today, then the first steps are the page; given jobs, then they stand in the day", async () => {
    read.isFirstDay = true;
    read.boards = [show({})];
    const empty = await open(TodayPage);
    expect(empty.words()).toContain("Welcome, Noa");
    expect(empty.words()).not.toContain("First steps");
    expect(empty.words()).not.toContain("Bax");
    expect(empty.parts("DayCard")).toEqual([]);
    await leave();

    read.boards = [show({ today: [kevins] })];
    const busy = await open(TodayPage);
    expect(busy.words()).toContain("First steps");
    expect(busy.parts("DayCard")).toHaveLength(1);
  });

  it("Given a second business is not read yet, then nothing says there are no jobs", async () => {
    read.boards = [show({}), { ...show({}, B), state: "loading", board: undefined as never }];
    const page = await open(TodayPage);

    expect(page.words()).not.toContain("New ones can still come in");
    expect(page.has("DayShape")).toBe(true);
  });
});

describe("the business's day", () => {
  it("Given a phone where it is another day, then the day over the title is the business's", async () => {
    // 9:41 AM of the 22nd in Chicago is the 23rd in Auckland.
    read.boards = [show({ timeZone: "Pacific/Auckland", day: "2026-12-23", today: [lindas] })];
    expect((await open(TodayPage)).words()[0]).toBe("Wednesday, December 23");
  });

  it("Given 00:00 passes while Today is open, then the next read shows the next day, its jobs, and what is not closed", async () => {
    read.boards = [show({ closed: [job("d1", { status: "done" })], openNow: [sarahs] })];
    const page = await open(TodayPage);
    expect(page.words()).toContain("On the way");

    const notClosed = {
      reason: "not_closed" as const,
      job: sarahs,
      jobs: 1,
      sinceDay: "2026-12-22",
      techName: "Dani",
    };
    read.boards = [
      {
        ...show({ day: "2026-12-23", needsYou: [notClosed], openNow: [sarahs] }),
        readAt: new Date(at("00:01", "2026-12-23")),
      },
    ];
    await settle();

    expect(page.words()[0]).toBe("Wednesday, December 23");
    expect(page.words()).toEqual(expect.arrayContaining(["Needs you", "1 job not closed"]));
    expect(page.words()).not.toContain("Done");
    expect(page.words()).not.toContain("On the way");
    await page.press("1 job not closed");
    expect(page.parts("JobRow")[0]?.onPress).toEqual(expect.any(Function));
  });
});

describe("more than one business, and reads that fail", () => {
  it("Given two businesses, then one card, and each has its name and its own jobs", async () => {
    seen.businesses = { [A]: OWNER, [B]: OWNER };
    read.boards = [show({ today: [lindas] }), show({ today: [kevins], openNow: [sarahs] }, B)];
    const page = await open(TodayPage);
    const words = page.words();

    expect(page.parts("DayCard")).toHaveLength(1);
    expect(words.indexOf("Bright Home")).toBeLessThan(words.indexOf("Linda Park"));
    expect(words.indexOf("Linda Park")).toBeLessThan(words.indexOf("Lone Star"));
    expect(words.indexOf("Lone Star")).toBeLessThan(words.indexOf("Kevin Brooks"));
  });

  it("Given the board can't load, then it says so in its place with Try again", async () => {
    const failed = { ...show({}), state: "failed", board: undefined as never };
    read.boards = [failed];
    const page = await open(TodayPage);

    await page.press("Try again");
    expect(failed.refetch).toHaveBeenCalledTimes(1);
    expect(page.has("DayCard")).toBe(false);
  });
});

describe("own jobs", () => {
  const here = job("e1", { techId: ME, status: "arrived" });
  const both = () => {
    seen.businesses = { [A]: [...OWNER, ...TECH] };
    read.boards = [show({ today: [lindas], openNow: [here] })];
  };

  it("Given the owner takes jobs, then their own come first, with offers over the jobs", async () => {
    both();
    read.offers = { ...read.offers, count: 1 };
    const words = (await open(TodayPage)).words();

    expect(words).toContain("You're at Sarah Miller's");
    expect(words.indexOf("Can you take this?")).toBeLessThan(words.indexOf("My jobs"));
    expect(words.indexOf("My jobs")).toBeLessThan(words.indexOf("Linda Park"));
  });

  it("Given the button of the first one, or a swipe, then the step is done from here; Do it now asks", async () => {
    both();
    const page = await open(TodayPage);

    await page.press("Close the job");
    expect(read.move).toHaveBeenCalledWith(
      expect.objectContaining({ businessId: A, jobId: here.id, to: "close" }),
    );
    read.movingId = here.id;
    await settle();
    expect(page.parts("JobRow")[0]?.action).toMatchObject({ busy: "Saving" });
    read.movingId = null;
    const linda = page.parts("JobRow").find(({ title }) => title === "Linda Park");
    const forward = linda?.forward as { onPress: () => void } | undefined;
    forward?.onPress();
    await settle();
    expect(page.words()).toContain("Do it now?");
  });
});
