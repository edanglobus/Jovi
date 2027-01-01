// Spec: agent-os/specs/2026-12-27-2350-dashboard-and-insights ("Today on the phone").
import type { Board, BoardJob, TodayItem } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import {
  A,
  at,
  board,
  CARLOS,
  DANI,
  james,
  job,
  kevins,
  lindas,
  MIKE_PHONE,
  roles,
  sarahs,
  tech,
  viewOf,
  without,
} from "../../../test/board.fake";
import { pastJobRoute } from "../past-job";
import { whoTakesItRoute } from "../who-takes-it";
import { canceledCard, doneCard, emptyDay, stepCards } from "./day-steps";

const late: TodayItem = {
  reason: "late",
  job: james,
  lateSince: at("09:00"),
  techPhone: MIKE_PHONE,
};
const noTech = (parts: Partial<BoardJob> = {}): TodayItem => ({
  reason: "no_tech",
  job: { ...kevins, ...parts },
});
const totals = (jobs: number) => ({ ...board().totals, jobs });

const cards = (parts: Partial<Board>, businesses = roles()) =>
  stepCards(board(parts), viewOf(businesses));
function onlyRow(parts: Partial<Board>, businesses = roles()) {
  const rows = cards(parts, businesses).flatMap((card) => card.rows);
  if (rows.length !== 1 || !rows[0]) throw new Error(`${rows.length} rows`);
  return rows[0];
}
const lineOf = (parts: Partial<BoardJob>) => {
  const { line, tone } = onlyRow({ needsYou: [noTech(parts)] });
  return [line, tone];
};

describe("the steps", () => {
  it("Given a job at each step, then the cards are in the order a job goes through them, each with what it means and how many it has; one with no job doesn't show", () => {
    const arrived = job("d1", { status: "arrived", scheduledAt: at("08:00") });
    const asked = noTech({ id: "asked", status: "offered", offeredTo: 1 });

    const shown = cards({
      openNow: [arrived, sarahs],
      today: [lindas],
      needsYou: [noTech(), asked],
    }).map((card) => [card.title, card.line, card.count]);

    expect(shown).toEqual([
      ["Needs a tech", "Nobody has it yet", "1"],
      ["Waiting for an answer", "Sent to a tech, no answer yet", "1"],
      ["Accepted", "A tech has it, not on the way yet", "1"],
      ["On the way", "Driving to the customer", "1"],
      ["Arrived", "At the customer, not closed yet", "1"],
    ]);
    expect(cards({ today: [lindas] })).toHaveLength(1);
  });

  it("Given a job the board holds in more than one place, then it has one row", () => {
    const row = onlyRow({
      openNow: [james],
      today: [james],
      needsYou: [late],
      techs: [tech(DANI, "Dani", { now: { job: james, start: at("09:00") } })],
    });

    expect(row.id).toBe(james.id);
  });

  it("Given jobs of earlier days that were not closed, then they are not at a step: Needs you has them; one with no time set still has its row", () => {
    const old = job("d3", { status: "arrived", scheduledAt: at("16:00", "2026-12-21") });
    const older = job("d4", { status: "arrived", scheduledAt: at("16:00", "2026-12-20") });
    const noTime = job("d6", { status: "arrived", scheduledAt: null });

    const row = onlyRow({
      openNow: [old, older, noTime],
      needsYou: [
        { reason: "not_closed", job: older, jobs: 2, sinceDay: "2026-12-20", techName: "Dani" },
      ],
    });

    expect(row.id).toBe(noTime.id);
  });

  it("Given that row's own job has no time set, then it is not at a step too", () => {
    const noTime = job("d6", { status: "arrived", scheduledAt: null });

    const shown = cards({
      openNow: [noTime],
      needsYou: [
        { reason: "not_closed", job: noTime, jobs: 1, sinceDay: "2026-12-20", techName: "Dani" },
      ],
    });

    expect(shown).toEqual([]);
  });

  it("Given two jobs at one step, then the earlier one is first", () => {
    const early = { ...lindas, id: "early", scheduledAt: at("11:00") };

    expect(cards({ today: [lindas, early] })[0]?.rows.map(({ id }) => id)).toEqual([
      "early",
      lindas.id,
    ]);
  });
});

describe("a late job", () => {
  it('stays at its step, its line says "Mike is 41 min late", the band counts it, and its button calls the tech', () => {
    const [card] = cards({ needsYou: [late], today: [lindas] });

    expect(card).toMatchObject({ step: "accepted", count: "1 of 2 late", hasLate: true });
    expect(cards({ needsYou: [late] })[0]?.count).toBe("1 late");
    expect(card?.rows[0]).toMatchObject({
      title: "James Carter, Rekey",
      line: "Mike is 41 min late",
      tone: "error",
      button: { label: "Call Mike", url: `tel:${MIKE_PHONE}` },
      job: james,
    });
  });

  it("Given a tech on the way before the job's time, then the line says how long and it is not counted as late; with no phone there is no button", () => {
    const [card] = cards({
      needsYou: [{ ...late, job: sarahs, lateSince: at("08:36"), techPhone: null } as TodayItem],
    });

    expect(card).toMatchObject({ step: "on_the_way", count: "1", hasLate: false });
    expect(card?.rows[0]).toMatchObject({
      line: "Dani, on the way for 1 h 5 min",
      tone: "warning",
      button: null,
    });
  });
});

describe("a job with no tech", () => {
  it("says its time; of another day the day too; once its time has come, or with none set, how long it waits", () => {
    expect([
      lineOf({}),
      lineOf({ scheduledAt: at("15:00", "2026-12-28") }),
      lineOf({ scheduledAt: at("09:29") }),
      lineOf({ scheduledAt: null, since: at("09:29") }),
    ]).toEqual([
      ["3:00 PM", "neutral"],
      ["Dec 28, 3:00 PM", "neutral"],
      ["9:29 AM, waiting 12 min", "warning"],
      ["Waiting 12 min", "warning"],
    ]);
  });

  it("says it is urgent and how many were asked", () => {
    expect([
      lineOf({ urgent: true })[0],
      lineOf({ status: "offered", offeredTo: 2 })[0],
      lineOf({ status: "offered", offeredTo: 1 })[0],
      lineOf({ status: "offered", offeredTo: 0 })[0],
    ]).toEqual([
      "3:00 PM, urgent",
      "3:00 PM, offered to 2 techs",
      "3:00 PM, offered to 1 tech",
      "3:00 PM",
    ]);
  });

  it('has Assign, which opens "Who should take it?"; without `job.assign`, no button', () => {
    const parts = { needsYou: [noTech()] };

    expect(onlyRow(parts).button).toEqual({
      label: "Assign",
      name: "Assign: Kevin Brooks, Car key",
      href: whoTakesItRoute(kevins, A, roles()),
    });
    expect(onlyRow(parts, without("job.assign")).button).toBeNull();
  });
});

describe("a taken job", () => {
  // Spec: agent-os/specs/2026-12-26-1930-today-shows-waiting-jobs (B762, B764).
  it('Given it starts later today, then "1:30 PM, Carlos" and Do it now; given its time has come or none is set, "Due now, Carlos" and no button', () => {
    const ahead = onlyRow({ today: [lindas] });
    const due = onlyRow({ openNow: [{ ...lindas, scheduledAt: at("09:35") }] });
    const justTaken = onlyRow({ openNow: [{ ...lindas, scheduledAt: null }] });

    expect(ahead).toMatchObject({
      line: "1:30 PM, Carlos",
      now: { id: lindas.id, tech: { id: CARLOS, name: "Carlos" }, planned: "Tue, Dec 22, 1:30 PM" },
    });
    expect([due.line, due.now]).toEqual(["Due now, Carlos", null]);
    expect([justTaken.line, justTaken.now]).toEqual(["Due now, Carlos", null]);
  });

  it("Given no rights to edit jobs, then no Do it now; given it may be neither opened nor canceled, no tap", () => {
    const parts = { today: [lindas] };

    expect(onlyRow(parts, without("job.create")).now).toBeNull();
    expect(onlyRow(parts).job).toEqual(lindas);
    expect(onlyRow(parts, without("job.cancel", "team.manage")).job).toBeNull();
  });
});

describe("Done and canceled", () => {
  const done = job("e1", { status: "done", amountCents: 18500 });
  const canceled = job("e2", { status: "canceled", customerName: "James Carter" });
  const closed = board({ closed: [done, canceled], revenueCents: 18500, totals: totals(2) });

  it("Given jobs closed today, then Done has them with the day's money on the band; a canceled one is in its own card, with no amount", () => {
    expect(doneCard(closed, viewOf())).toMatchObject({
      title: "Done",
      line: "Closed today",
      amount: "$185",
      rows: [
        {
          title: "Sarah Miller, Lockout",
          line: "Dani",
          amount: "$185",
          href: pastJobRoute(done.id, A),
        },
      ],
    });
    expect(canceledCard(closed, viewOf())).toMatchObject({
      title: "Canceled",
      rows: [
        {
          title: "James Carter, Lockout",
          amount: null,
          href: { pathname: "/past-job/[jobId]" },
        },
      ],
    });
  });

  // Spec: agent-os/specs/2026-12-29-1700-close-not-paid (B933)
  it("Given a job closed today as not paid, then its row says what is owed", () => {
    const notPaid = { amountCents: 16_000, taxBasisPoints: null, taxCents: 0, totalCents: 16_000 };
    const row = (parts: Partial<BoardJob>) =>
      doneCard(
        board({ closed: [{ ...james, status: "done", amountCents: null, ...parts }] }),
        viewOf(),
      )?.rows[0]?.amount;
    expect(row({ notPaid })).toBe("$160 not paid");
    expect(row({ notPaid: { ...notPaid, totalCents: null } })).toBe("Not paid yet");
  });

  it("Given none, then no card", () => {
    expect([doneCard(board(), viewOf()), canceledCard(board(), viewOf())]).toEqual([null, null]);
  });
});

describe("a day with no job", () => {
  it('says "Nothing booked today", "Press + when a customer calls."; without `job.create`, no "Press +"', () => {
    expect(emptyDay(board(), viewOf())).toEqual({
      title: "Nothing booked today",
      line: "Press + when a customer calls.",
    });
    expect(emptyDay(board(), viewOf(without("job.create")))?.line).toBeNull();
  });

  it("Given a job at any step, or a day whose jobs are closed, then it doesn't say so", () => {
    expect(emptyDay(board({ needsYou: [noTech()] }), viewOf())).toBeNull();
    expect(emptyDay(board({ totals: totals(1) }), viewOf())).toBeNull();
  });
});
