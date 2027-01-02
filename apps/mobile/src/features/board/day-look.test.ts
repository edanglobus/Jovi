// Spec: agent-os/specs/2026-12-28-1400-servlex-look (Today, the owner, B899): what the new Today says and what a
// press does. Data: apps/mobile/test/board.fake.ts, 9:41 AM on Tuesday, December 22 in Chicago.
import type { Board, BoardJob } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import {
  A,
  at,
  B,
  board,
  CARLOS,
  DANI,
  job,
  kevins,
  lindas,
  ME,
  MIKE,
  MIKE_PHONE,
  me,
  NOW,
  OWNER,
  roles,
  sarahs,
  TECH,
  tech,
  without,
} from "../../../test/board.fake";
import {
  canSwipe,
  dayCard,
  dayGroups,
  dayMoney,
  dayProgress,
  daysOf,
  dayTiles,
  laterGroup,
  mostUrgent,
  myJobsGroup,
  sentFirst,
} from "./day-look";

const plain = (text: string | undefined) => text?.replace(/\u202f/g, " ");
const techs = [tech(CARLOS, "Carlos Diaz"), tech(MIKE, "Mike"), tech(DANI, "Dani")];
const totals = board().totals;
const done = job("d1", { status: "done", amountCents: 24_000 });
const late = job("c2", {
  customerName: "James Carter",
  scheduledAt: at("09:00"),
  techId: MIKE,
  techName: "Mike",
});
const lateItem = {
  reason: "late" as const,
  job: late,
  lateSince: at("09:15"),
  techPhone: MIKE_PHONE,
};
const mine = (parts: Partial<BoardJob> = {}) =>
  job("e1", { techId: ME, techName: "Noa", ...parts });

function dayOf(parts: Partial<Board>, { businesses = roles(OWNER), now = NOW } = {}) {
  const read = { businessId: A, readAt: now, board: board({ techs, ...parts }) };
  const [of] = daysOf([read], { businesses, me });
  if (!of) throw new Error("no day");
  return of;
}
function cardOf(parts: Partial<Board>, more: Parameters<typeof dayOf>[1] = {}, name = "Noa") {
  const { title, line, action } = dayCard(dayOf(parts, more), name);
  return { title, line: plain(line), button: action?.label, press: action?.press };
}

describe("the blue card", () => {
  it("Given a late job and one with no tech, then it says the late one and calls its tech", () => {
    expect(cardOf({ needsYou: [lateItem], today: [kevins] })).toEqual({
      title: "Mike is 26 min late",
      line: "James Carter, 9:00 AM",
      button: "Call",
      press: { url: `tel:${MIKE_PHONE}` },
    });
  });

  it("Given a late tech with no phone saved, then the button opens the job", () => {
    const card = cardOf({ needsYou: [{ ...lateItem, techPhone: null }] });
    expect(card.button).toBe("Open");
    expect(card.press).toMatchObject({ href: { params: { jobId: late.id } } });
  });

  it("Given the owner is the one who is late, then it says so to them", () => {
    const own = mine({ scheduledAt: at("09:00") });
    const card = cardOf({ needsYou: [{ ...lateItem, job: own }] });
    expect(card.title).toBe("You're 26 min late");
    expect(card.button).toBe("Open");
  });

  it("Given a day that has started and a job with no tech, then it asks for a tech", () => {
    expect(cardOf({ today: [kevins, sarahs] })).toMatchObject({
      title: "1 job needs a tech",
      line: "It is at 3:00 PM",
      button: "Assign",
    });
  });

  it("Given a job with no set time that waits, then it says how long", () => {
    const waits = { ...kevins, scheduledAt: null, since: at("09:01") };
    expect(cardOf({ today: [waits, sarahs] }).line).toBe("It has waited 40 min");
  });

  it("Given no job has started before noon, then it says good morning by name, and who needs a tech", () => {
    expect(cardOf({ today: [kevins, lindas] })).toMatchObject({
      title: "Good morning, Noa",
      line: "2 jobs, 1 still needs a tech",
      button: "Assign",
    });
    expect(dayCard(dayOf({ today: [lindas] }), null).title).toBe("Good morning");
  });

  it("Given their own job is under way, then it says where they are", () => {
    expect(cardOf({ openNow: [mine({ status: "arrived" })] }).title).toBe(
      "You're at Sarah Miller's",
    );
    expect(cardOf({ openNow: [mine({ status: "on_the_way" })] }).title).toBe(
      "You're on the way to Sarah Miller",
    );
  });

  it("Given nothing needs the owner, then it says the next job", () => {
    const afternoon = { now: new Date(at("12:30")) };
    expect(cardOf({ today: [lindas] }, afternoon)).toMatchObject({
      title: "Nothing needs you now",
      line: "Next is Linda Park at 1:30 PM",
    });
  });

  it("Given jobs of yesterday not closed, then it says since when", () => {
    const old = job("f1", { status: "arrived", scheduledAt: at("16:00", "2026-12-21") });
    const card = cardOf({
      needsYou: [
        { reason: "not_closed", job: old, jobs: 2, sinceDay: "2026-12-21", techName: "Dani" },
      ],
    });
    expect(card.title).toBe("2 jobs not closed");
    expect(card.line).toBe("From yesterday");
  });

  it("Given all is done, then it says so with the day's money; given no jobs, how to add one", () => {
    const all = { ...totals, jobs: 3, done: 3, bookedCents: 157_500 };
    expect(cardOf({ closed: [done], totals: all })).toMatchObject({
      title: "No jobs ahead",
      line: "3 jobs done, $1,575 in all",
    });
    expect(cardOf({}).title).toBe("No jobs today");
    expect(cardOf({}, { businesses: without("job.create") }).line).toBeUndefined();
  });

  it("Given two businesses, then the most urgent of both is said, and the logo counts both", () => {
    const calm = board({ techs, closed: [done], totals: { ...totals, jobs: 1, done: 1 } });
    const busy = board({ techs, needsYou: [lateItem], totals: { ...totals, jobs: 2 } });
    const days = daysOf(
      [
        { businessId: A, readAt: NOW, board: calm },
        { businessId: B, readAt: NOW, board: busy },
      ],
      { businesses: { [A]: OWNER, [B]: OWNER } as never, me },
    );
    expect(mostUrgent(days)?.view.businessId).toBe(B);
    expect(dayProgress(days)).toEqual({ done: 1, all: 3, label: "1 of 3 jobs done" });
  });
});

describe("the jobs by step", () => {
  const day = () =>
    dayOf({ needsYou: [lateItem], today: [kevins, lindas], openNow: [sarahs], closed: [done] });

  it("Given a full day, then each job shows once, under its step, done last", () => {
    const groups = dayGroups(day(), null);
    expect(groups.map(({ title, rows }) => [title, rows.map(({ title }) => title)])).toEqual([
      ["Needs a tech", ["Kevin Brooks"]],
      ["Accepted", ["James Carter", "Linda Park"]],
      ["On the way", ["Sarah Miller"]],
      ["Done", ["Sarah Miller"]],
    ]);
  });

  // B957, picture 30: nobody has to look for the job they just sent.
  it("Given the job just sent, then its group is on top with who was asked, lit, and the rest stays in order", () => {
    const [old, fresh] = [
      job("o1", { status: "offered", offeredTo: 2, customerName: "Nina Patel" }),
      job("o2", { status: "offered", offeredTo: 1, customerName: "Grace Kim" }),
    ];
    const groups = dayGroups(dayOf({ openNow: [sarahs, old, fresh], closed: [done] }), null);
    const sent = { jobId: fresh.id, name: "Mike", isLit: true };

    const shown = sentFirst(groups, sent);

    expect(shown[0]).toMatchObject({ title: "Waiting for an answer" });
    expect(shown[0]?.rows.map(({ title, isLit, end }) => [title, isLit, end?.under])).toEqual([
      ["Grace Kim", true, "Mike"],
      ["Nina Patel", undefined, "Sent to 2 techs"],
    ]);
    expect(shown.slice(1)).toEqual(groups.filter(({ id }) => id !== "offered"));
    // Answered by now, or nothing was sent: the day as it is.
    expect(sentFirst(groups, { ...sent, jobId: done.id })).toEqual(groups);
    expect(sentFirst(groups, null)).toEqual(groups);
  });

  it("Given a late job, then its row says who and how late in the late color", () => {
    const row = dayGroups(day(), null)[1]?.rows[0];
    expect(row?.end).toMatchObject({ under: "Mike, 26 min late", underColor: "late" });
  });

  it("Given a tile is pressed, then only its jobs show", () => {
    expect(dayGroups(day(), "comingUp").map(({ id }) => id)).toEqual(["accepted"]);
    const tiles = dayTiles(day().day, "comingUp");
    expect(tiles.map(({ label, count, on }) => [label, count, on])).toEqual([
      ["Needs a tech", 1, false],
      ["Under way", 1, false],
      ["Coming up", 2, true],
      ["Done", 1, false],
    ]);
  });

  // Spec: agent-os/specs/2027-01-02-0000-iphone-test-notes (B996)
  it("Given a swipe on a tech's job, then Call that tech and Change tech; with no phone saved, the customer", () => {
    const withPhone = techs.map((one) => (one.id === CARLOS ? { ...one, phone: MIKE_PHONE } : one));
    const swiped = (parts: Partial<Board>) =>
      dayGroups(dayOf({ techs: withPhone, ...parts }), null)[0]?.rows[0]?.swipe ?? [];
    const labels = (parts: Partial<Board>) => swiped(parts).map(({ label }) => label);
    expect(labels({ today: [lindas] })).toEqual(["Call Carlos", "Change tech"]);
    expect(swiped({ today: [lindas] })[0]).toMatchObject({ press: { url: `tel:${MIKE_PHONE}` } });
    expect(labels({ today: [lindas], techs })).toEqual(["Call Linda", "Change tech"]);
    expect(labels({ closed: [{ ...done, techId: CARLOS }] })).toEqual(["Call Sarah"]);
  });

  it("Given an outside tech has the job, who is not among the board's techs, then it calls them too, by a number read at the press", () => {
    const hers = {
      ...lindas,
      techId: "00000000-0000-4000-8000-0000000000ef",
      techName: "Omar Aziz",
    };
    const first = (businesses?: ReturnType<typeof without>) =>
      dayGroups(dayOf({ today: [hers] }, businesses && { businesses }), null)[0]?.rows[0]?.swipe[0];
    expect(first()).toMatchObject({ label: "Call Omar", press: { callTechOf: hers.id } });
    expect(first(without("team.manage"))).toMatchObject({ label: "Call Linda" });
  });

  it("Given a done job, then only its customer can be called", () => {
    const row = dayGroups(dayOf({ closed: [done] }), null)[0]?.rows[0];
    expect(row?.swipe).toEqual([
      expect.objectContaining({ label: "Call Sarah", press: { callCustomerOf: done.id } }),
    ]);
    expect(row?.end).toEqual({ top: "$240", under: "Dani" });
  });

  // Spec: agent-os/specs/2027-01-01-2030-qa-new-look
  it("Given a done job with tax on top, then its row says all the customer paid, as Booked counts it", () => {
    const row = dayGroups(dayOf({ closed: [{ ...done, taxCents: 1_920 }] }), null)[0]?.rows[0];
    expect(row?.end).toEqual({ top: "$259.20", under: "Dani" });
  });

  it("Given a done job the customer didn't pay (B933), then its row says what is owed", () => {
    const owes = (totalCents: number | null) => {
      const notPaid = { amountCents: totalCents, taxBasisPoints: null, taxCents: 0, totalCents };
      const one = { ...done, amountCents: null, notPaid };
      return dayGroups(dayOf({ closed: [one] }), null)[0]?.rows[0]?.end;
    };
    expect(owes(22_000)).toEqual({ top: "$220 not paid", under: "Dani" });
    expect(owes(null)).toEqual({ top: "Not paid yet", under: "Dani" });
  });

  it("Given someone who may not see customers, then Call customer is not there", () => {
    const of = dayOf({ today: [lindas] }, { businesses: without("customer.view") });
    expect(dayGroups(of, null)[0]?.rows[0]?.swipe.map(({ id }) => id)).not.toContain("customer");
  });

  it("Given a business of one, then nothing speaks of techs", () => {
    const alone = roles([...OWNER, ...TECH]);
    const of = dayOf(
      { techs: [], today: [kevins, mine()], closed: [mine({ id: done.id, status: "done" })] },
      { businesses: alone },
    );
    const groups = dayGroups(of, null);
    const said = [
      dayCard(of, "Noa").title,
      ...dayTiles(of.day, null).map(({ label }) => label),
      ...groups.flatMap(({ title, rows }) => [
        title,
        ...rows.flatMap(({ action, end, swipe }) => [
          action?.label,
          end?.under,
          ...swipe.map(({ label }) => label),
        ]),
      ]),
    ];
    expect(said.join()).not.toMatch(/tech|Assign|You,/i);
    expect(said).toContain("Not taken yet");
  });
});

describe("the day's money", () => {
  it("Given what is paid, then Paid so far is that and not what waits on an invoice", () => {
    const day = { ...totals, bookedCents: 157_500, paidCents: 33_500, leftCents: 97_675 };
    const money = dayMoney(board({ totals: day, revenueCents: 63_500 }));
    expect(money.map(({ label, value }) => [label, value])).toEqual([
      ["Booked", "$1,575"],
      ["Paid so far", "$335"],
      ["Left for you", "$976.75"],
    ]);
  });

  it("Given someone who can't see invoices, then Paid so far is not said", () => {
    const money = dayMoney(board({ totals: { ...totals, paidCents: null }, revenueCents: 63_500 }));
    expect(money.map(({ label }) => label)).toEqual(["Booked"]);
  });

  it("Given an API from before paidCents or no right to balances, then it falls back and leaves out", () => {
    expect(dayMoney(board({ revenueCents: 63_500 })).map(({ value }) => value)).toEqual([
      "$0",
      "$635",
    ]);
  });
});

describe("what a press opens", () => {
  const pressOf = (one: BoardJob, businesses = roles([...OWNER, ...TECH])) =>
    dayGroups(dayOf({ today: [one], closed: [done] }, { businesses }), "comingUp")[0]?.rows[0]
      ?.press;

  it("Given the owner's own open job, then the page they work on it from; a tech's job, its own page", () => {
    expect(pressOf(mine())).toEqual({ href: me.jobRoute(A, mine().id) });
    expect(pressOf(lindas)).toMatchObject({ href: { pathname: "/owner-job/[jobId]" } });
  });

  it("Given someone who takes no jobs, then their own is as any other", () => {
    expect(pressOf(mine(), roles(OWNER))).toMatchObject({
      href: { pathname: "/owner-job/[jobId]" },
    });
  });
});

describe("my jobs", () => {
  const both = roles([...OWNER, ...TECH]);
  const coming = mine({ scheduledAt: at("13:00"), address: "9 Meisel Ave, Springfield, NJ 07081" });
  const here = mine({ id: "0193b6a0-7c00-7000-8000-0000000000e2", status: "arrived" });
  const of = (parts: Partial<Board>, businesses = both) => dayOf(parts, { businesses });

  it("Given own jobs today, then they are first, the one they are at with its step as a button, and in no other group", () => {
    const day = of({ today: [lindas, coming], openNow: [here, sarahs] });
    const group = myJobsGroup(day);
    expect(group).toMatchObject({ title: "My jobs", end: "2 left" });
    const [first, second] = group?.rows ?? [];
    expect(first).toMatchObject({
      id: here.id,
      action: {
        label: "Close the job",
        spoken: "Close the job Sarah Miller",
        press: { move: { businessId: A, jobId: here.id, to: "close" } },
      },
    });
    expect(second).toMatchObject({ id: coming.id, end: { under: "Accepted" }, action: null });
    expect(plain(second?.end?.top)).toBe("1:00 PM");
    const others = dayGroups(day, null).flatMap(({ rows }) => rows.map(({ id }) => id));
    expect(others).toEqual([lindas.id, sarahs.id]);
  });

  it("Given the next one is not started, then its line has the time and the street, and the button sets off", () => {
    const [first] = myJobsGroup(of({ today: [coming] }))?.rows ?? [];
    expect(plain(first?.line)).toMatch(/^1:00 PM, 9 Meisel Ave/);
    expect(first?.action).toMatchObject({
      label: "On my way",
      press: { move: { to: "on_the_way", address: coming.address } },
    });
  });

  it("Given none of their own, or a business of one, then there is no such group and no sign", () => {
    expect(myJobsGroup(of({ today: [lindas] }))).toBeNull();
    const alone = of({ techs: [], today: [coming] });
    expect(myJobsGroup(alone)).toBeNull();
    const [row] = dayGroups(alone, null)[0]?.rows ?? [];
    expect(row).toMatchObject({ id: coming.id, forward: { label: "On my way" } });
    expect(row?.mark).toBeUndefined();
  });

  it("Given own jobs among everyone's, then each has the You sign, once", () => {
    const tomorrow = mine({ scheduledAt: at("09:00", "2026-12-23") });
    const day = of({
      today: [coming],
      closed: [mine({ id: done.id, status: "done", amountCents: 9_000 })],
      comingUp: { jobs: [tomorrow, lindas], count: 2 },
    });
    const [closed] = dayGroups(day, "done")[0]?.rows ?? [];
    expect(closed).toMatchObject({ mark: "Owned by you", end: { top: "$90" } });
    expect(closed?.end?.under).toBeUndefined();
    const [filtered] = dayGroups(day, "comingUp")[0]?.rows ?? [];
    expect(filtered).toMatchObject({ id: coming.id, mark: "Owned by you" });
    expect(laterGroup(day)?.rows.map(({ mark }) => mark)).toEqual(["Owned by you", undefined]);
  });

  it("Given a step still waits on the phone, then no other step is offered for that job", () => {
    const day = of({ today: [coming] });
    const waits = { ...day, view: { ...day.view, waiting: new Set([coming.id]) } };
    const [row] = myJobsGroup(waits)?.rows ?? [];
    expect(row).toMatchObject({ forward: null, action: null, end: { under: "Accepted" } });
    expect(row?.swipe.map(({ id }) => id)).toEqual(["customer"]);
  });
});

describe("the swipe to the next step", () => {
  const forwardOf = (parts: Partial<Board>, businesses = roles()) =>
    dayGroups(dayOf(parts, { businesses }), null)[0]?.rows[0]?.forward;

  it("Given a job with no tech, then who can take it", () => {
    expect(forwardOf({ today: [kevins] })).toMatchObject({
      label: "Give it",
      press: { href: { pathname: "/who-takes-it/[jobId]" } },
    });
  });

  it("Given a tech's job still ahead, then Do it now asks first; under way, late or done, nothing", () => {
    expect(forwardOf({ today: [lindas] })).toMatchObject({
      label: "Do it now",
      press: { startNow: { id: lindas.id, tech: { name: "Carlos" } } },
    });
    expect(forwardOf({ openNow: [sarahs] })).toBeNull();
    expect(forwardOf({ needsYou: [lateItem] })).toBeNull();
    expect(forwardOf({ closed: [done] })).toBeNull();
  });

  it("Given a job of a later day, then Do it now, and the day can be swiped; with no jobs it can't", () => {
    const day = dayOf({
      comingUp: { jobs: [job("a1", { scheduledAt: at("09:00", "2026-12-23") })], count: 1 },
    });
    expect(laterGroup(day)?.rows[0]?.forward?.label).toBe("Do it now");
    expect(canSwipe(day)).toBe(true);
    expect(canSwipe(dayOf({}))).toBe(false);
  });
});

describe("later days", () => {
  const tomorrow = job("a1", { scheduledAt: at("09:00", "2026-12-23") });
  const friday = job("a2", { scheduledAt: at("09:00", "2026-12-25") });
  const later = (jobs: BoardJob[], count = jobs.length) =>
    laterGroup(dayOf({ comingUp: { jobs, count } }));

  it("Given all of them are tomorrow, then the title says so and rows show only the time", () => {
    const group = later([tomorrow]);
    expect(group).toMatchObject({ title: "Tomorrow", end: "1 job" });
    expect(plain(group?.rows[0]?.end?.top)).toBe("9:00 AM");
  });

  it("Given more days, then each row has its day; given none, then nothing", () => {
    const group = later([tomorrow, friday], 7);
    expect(group).toMatchObject({ title: "Coming up", end: "7 jobs" });
    expect(group?.rows[1]?.end?.top).toContain("Dec 25");
    expect(later([])).toBeNull();
  });
});

describe("the live dot (B999)", () => {
  const liveOf = (group: { rows: { title: string; live?: string }[] } | null | undefined) =>
    group?.rows.map(({ title, live }) => [title, live ?? null]);

  it("Given a job on the way or arrived, then its row is live, also among My jobs; no other step is", () => {
    const of = dayOf({
      today: [
        kevins,
        job("l1", { customerName: "Owen", status: "on_the_way", techId: MIKE, techName: "Mike" }),
        job("l2", { customerName: "Lucy", status: "arrived", techId: DANI, techName: "Dani" }),
        job("l3", { customerName: "Ann", status: "accepted", techId: DANI, techName: "Dani" }),
        mine({ customerName: "Own", status: "arrived" }),
        { ...done, customerName: "Alice" },
      ],
    });
    const rows = [...dayGroups(of, null).flatMap((group) => liveOf(group) ?? [])];

    expect(rows.filter(([, live]) => live)).toEqual(
      expect.arrayContaining([
        ["Owen", "Live now"],
        ["Lucy", "Live now"],
      ]),
    );
    expect(rows.filter(([, live]) => live)).toHaveLength(2);
    expect(liveOf(myJobsGroup(of))).toEqual([["Own", "Live now"]]);
  });
});
