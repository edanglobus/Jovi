// Spec: agent-os/specs/2026-12-24-0040-phone-today-v4 (B352, "The page"): which parts Today has, in order,
// and the line under its title.
//
// Assumed door (`./today`):
//   todayParts(businesses, { hasNextJob })   { kind, businessId? }[], top to bottom; kinds: offers, getStarted,
//     nextJob, board, laterOwn, waiting, schedule
//   todayLine({ now, timeZone, boards, schedule })   `timeZone`: the phone's; `boards`: one per board business,
//     undefined until read; `schedule`: undefined until read. Techs only: no board at all
import type { Board, BusinessActions, MySchedule, ScheduleJob } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { t } from "../../i18n";

const load = () => import("./today");

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const B = "0193b6a0-7c00-7000-8000-00000000000b";
const OWNER = ["job.view_all", "job.create", "business.manage"];
const TECH = ["job.accept", "job.update_status", "job.close"];
const roles = (parts: Record<string, string[]>) => parts as BusinessActions;
const kindsOf = async (businesses: BusinessActions, hasNextJob = false) =>
  (await load()).todayParts(businesses, { hasNextJob }).map((part) => part.kind);

const NOW = new Date("2026-12-22T15:41:00.000Z");
const board = (jobs: number, bookedCents: number, day = "2026-12-22"): Board => ({
  timeZone: "America/Chicago",
  day,
  openNow: [],
  today: [],
  closed: [],
  revenueCents: 0,
  needsYou: [],
  needsYouCount: 0,
  unpaid: null,
  comingUp: { jobs: [], count: 0 },
  techs: [],
  totals: { jobs, done: 0, inProgress: 0, bookedCents, techsOweCents: null, leftCents: null },
  settleUpOn: "2026-12-25",
});
const schedule = (days: string[]): MySchedule => ({
  businesses: [{ id: A, name: "Key Pro", timeZone: "America/Chicago", today: "2026-12-22" }],
  jobs: days.map(
    (day, index): ScheduleJob => ({
      id: `job-${index}`,
      businessId: A,
      status: "accepted",
      urgent: false,
      jobType: { name: "Lockout", icon: "key" },
      address: "12 Oak St",
      start: `${day}T18:00:00.000Z`,
      scheduledAt: `${day}T18:00:00.000Z`,
      minutes: 60,
      day,
    }),
  ),
});
type Line = Parameters<Awaited<ReturnType<typeof load>>["todayLine"]>[0];
const lineOf = async (parts: Partial<Line>) =>
  (await load()).todayLine({
    now: NOW,
    timeZone: "America/Chicago",
    boards: [],
    schedule: undefined,
    ...parts,
  });

describe("the parts of Today", () => {
  it("Given an owner, a tech, and an owner who also works jobs, then each sees the parts of shape.md in that order, and no other", async () => {
    const both = roles({ [A]: [...OWNER, ...TECH] });

    const owner = await kindsOf(roles({ [A]: OWNER }));
    const tech = await kindsOf(roles({ [A]: TECH }));
    const ownerWorks = await kindsOf(both, true);
    const ownerWithNoNextJob = await kindsOf(both);

    expect(owner).toEqual(["getStarted", "board"]);
    // A tech's next job card stays with no job: it says where the next one will show.
    expect(tech).toEqual(["offers", "thanks", "nextJob", "laterOwn", "waiting", "schedule"]);
    expect(ownerWorks).toEqual([
      "offers",
      "thanks",
      "getStarted",
      "nextJob",
      "board",
      "waiting",
      "schedule",
    ]);
    // Given no job, an owner with a board sees no "Your next job shows here" card.
    expect(ownerWithNoNextJob).not.toContain("nextJob");
  });

  it("Given an owner who also works for another employer, then Later today has a part for those jobs", async () => {
    const kinds = await kindsOf(roles({ [A]: [...OWNER, ...TECH], [B]: TECH }), true);

    expect(kinds).toContain("laterOwn");
    expect(kinds.indexOf("laterOwn")).toBeGreaterThan(kinds.indexOf("board"));
  });

  it("Given `job.view_all` in business A only, then only A has a board", async () => {
    const { todayParts } = await load();

    const parts = todayParts(roles({ [A]: OWNER, [B]: TECH }), { hasNextJob: false });

    expect(parts.filter((part) => part.kind === "board")).toEqual([
      { kind: "board", businessId: A },
    ]);
  });

  // Moved from board/get-started.test.ts (B330): the person's next job now sits between cards and boards.
  it("Given the phone with two businesses, then each has its own get started card, over the boards", async () => {
    const { todayParts } = await load();

    const parts = todayParts(roles({ [A]: OWNER, [B]: OWNER }), { hasNextJob: false });

    expect(parts).toEqual([
      { kind: "getStarted", businessId: A },
      { kind: "getStarted", businessId: B },
      { kind: "board", businessId: A },
      { kind: "board", businessId: B },
    ]);
  });

  it('Given a person with none of the parts, then "Coming soon" shows as before', async () => {
    const kinds = await kindsOf(roles({ [A]: ["customer.view"] }));

    expect(kinds).toEqual([]);
    expect(t("tabs.soon")).toBe("Coming soon");
  });
});

// Spec: agent-os/specs/2026-12-25-2235-backgrounds-dark-mode (Background, B676).
describe("the day's jobs, for the street", () => {
  const jobsOf = async (
    parts: Partial<Parameters<Awaited<ReturnType<typeof load>>["streetJobs"]>[0]>,
  ) =>
    (await load()).streetJobs({
      now: NOW,
      businesses: {},
      boards: [],
      schedule: undefined,
      hasProblem: false,
      ...parts,
    });
  const some = (count: number) => Array.from({ length: count }, () => ({})) as Board["today"];
  const busy = (openNow: number, today: number, closed: number): Board => ({
    ...board(0, 0),
    openNow: some(openNow) as Board["openNow"],
    today: some(today),
    closed: some(closed) as Board["closed"],
  });

  it("Given boards, then all their open and later jobs are to do, and closed ones closed", async () => {
    expect(await jobsOf({ boards: [busy(1, 2, 3), busy(0, 1, 1)] })).toEqual({
      toDo: 4,
      closed: 4,
    });
  });

  it("Given a tech with no board, then today's jobs are to do; closed ones are not known, so he never sleeps", async () => {
    const days = ["2026-12-22", "2026-12-23"];

    expect(await jobsOf({ schedule: schedule(days) })).toEqual({ toDo: 1, closed: 0 });
  });

  it("Given my board here is all closed and I am a tech in another business, then its job today is still to do, and nothing is known before it is read", async () => {
    const businesses = roles({ [A]: TECH, [B]: [...OWNER, ...TECH] });
    const boards = [busy(0, 0, 3)];
    const here = schedule(["2026-12-22", "2026-12-23"]);

    expect(await jobsOf({ businesses, boards, schedule: here })).toEqual({ toDo: 1, closed: 3 });
    expect(await jobsOf({ businesses, boards })).toBeNull();
  });

  it("Given I do jobs myself in the business with my board, then they count once, and the schedule is not waited for", async () => {
    const businesses = roles({ [A]: [...OWNER, ...TECH] });
    const boards = [busy(0, 1, 0)];
    const mine = schedule(["2026-12-22"]);

    expect(await jobsOf({ businesses, boards, schedule: mine })).toEqual({ toDo: 1, closed: 0 });
    expect(await jobsOf({ businesses, boards })).toEqual({ toDo: 1, closed: 0 });
  });

  it("Given a board or schedule not read yet, or a problem on the page, then nothing is known", async () => {
    const all = [
      await jobsOf({ boards: [busy(1, 0, 0), undefined] }),
      await jobsOf({}),
      await jobsOf({ boards: [busy(1, 0, 0)], hasProblem: true }),
    ];

    expect(all).toEqual([null, null, null]);
  });
});

describe("the line under the title", () => {
  it('Given one board, then the line reads "4 jobs, $895 booked"; with no jobs "Tue, Dec 22, an open day", by the business\'s own day', async () => {
    const busy = await lineOf({ boards: [board(4, 89500)] });
    // Dec 23 already where the phone is.
    const open = await lineOf({
      boards: [board(0, 0)],
      now: new Date("2026-12-23T03:00:00.000Z"),
      timeZone: "Europe/London",
    });

    expect(busy).toBe("4 jobs, $895 booked");
    expect(open).toBe("Tue, Dec 22, an open day");
  });

  it('Given a tech, then the line reads "Tue, Dec 22, 3 jobs", "1 job", or "no open jobs", also after the last one closed', async () => {
    const today = "2026-12-22";

    const lines = await Promise.all(
      [[today, today, today, "2026-12-23"], [today], []].map((days) =>
        lineOf({ schedule: schedule(days) }),
      ),
    );

    expect(lines).toEqual([
      "Tue, Dec 22, 3 jobs",
      "Tue, Dec 22, 1 job",
      "Tue, Dec 22, no open jobs",
    ]);
  });

  it("Given two boards, or a read that has not answered, then the line is only the date", async () => {
    const lines = [
      await lineOf({ boards: [board(4, 89500), board(2, 10000)] }),
      await lineOf({ boards: [undefined] }),
      await lineOf({}),
    ];

    expect(lines).toEqual(["Tue, Dec 22", "Tue, Dec 22", "Tue, Dec 22"]);
  });
});

// Spec: agent-os/specs/2026-12-27-1335-today-talks (B864).
describe("the title says hello", () => {
  it('Given Sam by the phone\'s clock, then "Morning" from 5, "Afternoon" from 12, "Evening" from 17 and "Hi" from 22 until 5', async () => {
    const { todayTitle } = await load();
    const at = (hour: number) => todayTitle({ hour, name: "Sam Carter" });

    expect([4, 5, 11, 12, 16, 17, 21, 22, 0].map(at)).toEqual([
      "Hi, Sam",
      "Morning, Sam",
      "Morning, Sam",
      "Afternoon, Sam",
      "Afternoon, Sam",
      "Evening, Sam",
      "Evening, Sam",
      "Hi, Sam",
      "Hi, Sam",
    ]);
  });

  it("Given no name, or one not read yet, then only the first word", async () => {
    const { todayTitle } = await load();

    expect([null, undefined, "  "].map((name) => todayTitle({ hour: 8, name }))).toEqual([
      "Morning",
      "Morning",
      "Morning",
    ]);
  });
});

describe("what an owner's line says first", () => {
  type Waiting = Extract<Board["needsYou"][number], { reason: "no_tech" }>["job"];
  const waiting = (parts: Partial<Waiting> = {}) => ({
    reason: "no_tech" as const,
    job: {
      customerName: "Lucy Hart",
      jobType: { name: "Rekey", icon: "key" },
      scheduledAt: "2026-12-22T15:02:00.000Z",
      ...parts,
    } as Waiting,
  });
  const lineWith = (needsYou: Board["needsYou"]) =>
    lineOf({ boards: [{ ...board(9, 174000), needsYou }] });

  it("Given jobs with no tech, then it says how many and the first; other rows of Needs you don't count", async () => {
    const late = { reason: "late", job: waiting().job } as Board["needsYou"][number];

    expect(await lineWith([late, waiting(), waiting({ customerName: "Ben Ortiz" })])).toBe(
      "9 jobs, $1,740 booked. 2 still need a tech. First: Lucy Hart, 9:02 AM.",
    );
    expect(await lineWith([waiting()])).toBe(
      "9 jobs, $1,740 booked. 1 still needs a tech: Lucy Hart, 9:02 AM.",
    );
    expect(await lineWith([late])).toBe("9 jobs, $1,740 booked");
  });

  it("Given more rows than the board lists, then no count that could be too low", async () => {
    const line = await lineOf({
      boards: [{ ...board(9, 174000), needsYou: [waiting()], needsYouCount: 51 }],
    });

    expect(line).toBe("9 jobs, $1,740 booked");
  });

  it("Given no customer name, no set time or another day, then the job type, no time, or its day", async () => {
    const [nameless, now, later] = await Promise.all([
      lineWith([waiting({ customerName: null })]),
      lineWith([waiting({ scheduledAt: null })]),
      lineWith([waiting({ scheduledAt: "2026-12-24T15:02:00.000Z" })]),
    ]);

    expect(nameless).toMatch(/: Rekey, 9:02 AM\.$/);
    expect(now).toMatch(/: Lucy Hart\.$/);
    expect(later).toMatch(/: Lucy Hart, .*Dec 24, 9:02 AM\.$/);
  });
});
