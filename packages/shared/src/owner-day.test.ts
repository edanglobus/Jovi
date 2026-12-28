// Spec: agent-os/specs/2026-12-28-1400-servlex-look (Today, the owner; B899). Now is noon on Monday
// Dec 28 2026 in Springfield (New York time) unless a test says so.
import { describe, expect, it } from "vitest";
import type { Board, BoardJob, TodayTech } from "./contract/jobs";
import { ownerDay } from "./owner-day";

const ME = "0193b6a0-7c00-7000-8000-0000000000a0";
const MIKE = "0193b6a0-7c00-7000-8000-0000000000a1";
const at = (clock: string, day = "2026-12-28") =>
  new Date(`${day}T${clock}:00-05:00`).toISOString();

const job = (id: string, clock: string | null, parts: Partial<BoardJob> = {}): BoardJob => ({
  id,
  number: 1042,
  customerName: id,
  status: "accepted",
  urgent: false,
  scheduledAt: clock && at(clock),
  jobType: { name: "Lockout", icon: "key" },
  techId: MIKE,
  techName: "Mike Reyes",
  since: at("07:00"),
  offeredTo: 0,
  amountCents: null,
  ...parts,
});
const open = (id: string, clock: string, parts: Partial<BoardJob> = {}) =>
  job(id, clock, { status: "new", techId: null, techName: null, ...parts });
const done = (id: string) => job(id, "08:00", { status: "done", amountCents: 15_000 });
const tech = (id: string) => ({ id, name: "Mike", now: null }) as TodayTech;

const board = ({ jobs, ...parts }: Partial<Board> & { jobs?: number } = {}): Board => ({
  timeZone: "America/New_York",
  day: "2026-12-28",
  openNow: [],
  today: [],
  closed: [],
  revenueCents: 0,
  needsYou: [],
  needsYouCount: 0,
  unpaid: null,
  comingUp: { jobs: [], count: 0 },
  techs: [tech(MIKE)],
  totals: {
    jobs: jobs ?? 0,
    done: parts.closed?.length ?? 0,
    inProgress: 0,
    bookedCents: 0,
    techsOweCents: null,
    leftCents: null,
  },
  settleUpOn: "2027-01-01",
  ...parts,
});
const late = (one: BoardJob, since: string, techPhone: string | null = "+15125550142") =>
  ({ reason: "late", job: one, lateSince: at(since), techPhone }) as const;
const dayOf = (of: Board, now = at("12:00")) => ownerDay(of, { now: new Date(now), me: ME });

describe("the blue card", () => {
  const owen = job("Owen", "11:35", { status: "on_the_way" });
  const nina = open("Nina", "14:15");

  it("Given a late job, a job with no tech and a normal day, then it says the late job; without it the job with no tech; else the next job", () => {
    const grace = job("Grace", "13:00");
    const rest = { today: [grace, nina], closed: [done("Alice")] };

    const withLate = dayOf(board({ ...rest, openNow: [owen], needsYou: [late(owen, "11:35")] }));
    const withoutLate = dayOf(board(rest));
    const normal = dayOf(board({ ...rest, today: [grace] }));

    expect(withLate.now).toMatchObject({
      kind: "late",
      job: { job: owen, late: { since: at("11:35"), phone: "+15125550142" } },
    });
    expect(withoutLate.now).toMatchObject({ kind: "needsTech", jobs: [{ job: nina }] });
    expect(normal.now).toMatchObject({ kind: "next", job: { job: grace } });
  });

  it("Given two late jobs, then the one late for longest is said", () => {
    const [a, b] = [job("A", "11:00"), job("B", "10:00")];

    const day = dayOf(board({ openNow: [a, b], needsYou: [late(a, "11:00"), late(b, "10:00")] }));

    expect(day.now).toMatchObject({ kind: "late", job: { job: b } });
  });

  it("Given a tech on the way before the start, then nobody is late yet", () => {
    const early = job("Early", "13:00", { status: "on_the_way" });

    const day = dayOf(board({ today: [early], needsYou: [late(early, "10:30")] }));

    expect(day.now).toEqual({ kind: "underWay", jobs: 1 });
    expect(day.steps[0]?.jobs[0]?.late).toBeNull();
  });

  it("Given it is before noon and no job has started, then it says good morning with the jobs that need a tech; once one started or it is noon, it does not", () => {
    const today = { today: [job("Alice", "13:00"), nina] };

    expect(dayOf(board(today), at("07:20")).now).toMatchObject({
      kind: "morning",
      jobs: 2,
      needTech: [{ job: nina }],
    });
    expect(dayOf(board({ ...today, closed: [done("Tom")] }), at("10:00")).now.kind).toBe(
      "needsTech",
    );
    expect(dayOf(board(today), at("12:00")).now.kind).toBe("needsTech");
    expect(dayOf(board({ today: [job("Omar", "08:30")] }), at("00:05")).now.kind).toBe("next");
  });

  it("Given the owner's own job, then it is said when it comes before the first job with no tech", () => {
    const mine = job("Mine", "14:00", { techId: ME });
    const eva = open("Eva", "16:00");
    const closed = [done("Alice")];

    expect(dayOf(board({ closed, today: [mine, eva] })).now).toMatchObject({
      kind: "own",
      job: { job: mine, isMine: true },
    });
    expect(dayOf(board({ closed, today: [open("Early", "13:00"), mine] })).now.kind).toBe(
      "needsTech",
    );
  });

  it("Given only a job of yesterday that was not closed, then it says so and the day is not quiet", () => {
    const old = job("Old", null, { status: "arrived" });
    const item = {
      reason: "not_closed",
      job: old,
      jobs: 1,
      sinceDay: "2026-12-27",
      techName: "Mike",
    } as const;

    const day = dayOf(board({ openNow: [old], needsYou: [item] }));

    expect(day.now).toEqual({ kind: "notClosed", jobs: 1, sinceDay: "2026-12-27" });
    expect(day.isQuiet).toBe(false);
    expect(day.steps).toEqual([]);
  });

  it("Given every job is done, or there was none, then it says that and the day is quiet; a job for tonight ends it", () => {
    const closed = [done("Alice"), done("Tom")];

    const all = dayOf(board({ jobs: 2, closed }));
    const none = dayOf(board());
    const tonight = dayOf(board({ jobs: 3, closed, today: [open("Noah", "22:15")] }));

    expect([all.now, all.isQuiet]).toEqual([{ kind: "allDone", jobs: 2 }, true]);
    expect([none.now, none.isQuiet]).toEqual([{ kind: "noJobs" }, true]);
    expect([tonight.now.kind, tonight.isQuiet]).toEqual(["needsTech", false]);
  });
});

describe("the steps", () => {
  it("Given each job of the day, then it shows once, under its step by start, done last, and a canceled one at none", () => {
    const nina = open("Nina", "14:15");
    const sent = open("Ivan", "13:15", { status: "offered", offeredTo: 2 });
    const lucy = job("Lucy", "11:30", { status: "arrived" });
    const [first, second] = [job("First", "13:00"), job("Second", "15:00")];
    const canceled = job("Gone", "09:00", { status: "canceled" });

    const { steps } = dayOf(
      board({
        openNow: [lucy],
        today: [second, nina, first, sent],
        needsYou: [{ reason: "no_tech", job: nina }],
        techs: [{ ...tech(MIKE), now: { job: lucy, start: at("11:30") } }],
        closed: [done("Alice"), canceled],
      }),
    );

    expect(steps.map(({ step, jobs }) => [step, jobs.map((one) => one.job.id)])).toEqual([
      ["needs_tech", ["Nina"]],
      ["offered", ["Ivan"]],
      ["accepted", ["First", "Second"]],
      ["arrived", ["Lucy"]],
      ["done", ["Alice"]],
    ]);
  });
});

describe("a business of one", () => {
  it("Given nobody but the owner takes jobs, then they work alone; with one tech they don't", () => {
    expect(dayOf(board({ techs: [] })).worksAlone).toBe(true);
    expect(dayOf(board({ techs: [tech(ME)] })).worksAlone).toBe(true);
    expect(dayOf(board({ techs: [tech(ME), tech(MIKE)] })).worksAlone).toBe(false);
  });
});
