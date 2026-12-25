// Spec: agent-os/specs/2026-12-24-0040-phone-today-v4 (B352, "Your techs, Later today, Closed today").
//
// Assumed door (`./techs`), each takes (board, { now, businessId, businesses, me }):
//   techsCard   { rows: { id, name, line, job }[], empty: { title, href } | null }
//   laterCard   { rows: { id, title, line, job }[], empty: { title, line, outline } | null }
//   closedCard  { amount, rows: { id, title, amount, href }[] } | null
// `job`: whose Job actions a tap opens; null: the row is no button.
import type { TodayTech } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { pastJobRoute } from "../past-job";
import {
  A,
  at,
  board,
  CARLOS,
  DANI,
  job,
  lindas,
  MIKE,
  roles,
  sarahs,
  tech,
  viewOf,
  without,
} from "./fake-board";

const load = () => import("./techs");

const totals = (jobs: number) => ({ ...board().totals, jobs });
const on = (status: "on_the_way" | "arrived" | "accepted", customerName: string | null) => ({
  now: { job: { ...sarahs, status, customerName }, start: at("10:30") },
});

async function rowOf(one: TodayTech, today = [lindas], businesses = roles()) {
  const { techsCard } = await load();
  const row = techsCard(board({ techs: [one], today }), viewOf(businesses)).rows[0];
  if (!row) throw new Error("no row");
  return row;
}

describe("Your techs", () => {
  it('Given a tech on the way, arrived or due, then the line is "On the way to Sarah Miller, 10:30 AM", "At ..." or "Due at ..."; with no customer name, the job type and number', async () => {
    const rows = [
      await rowOf(tech(DANI, "Dani", on("on_the_way", "Sarah Miller"))),
      await rowOf(tech(DANI, "Dani", on("arrived", "Sarah Miller"))),
      await rowOf(tech(DANI, "Dani", on("accepted", "Sarah Miller"))),
      await rowOf(tech(DANI, "Dani", on("on_the_way", null))),
    ];

    const lines = rows.map((row) => row.line);

    expect(lines.slice(0, 3)).toEqual([
      "On the way to Sarah Miller, 10:30 AM",
      "At Sarah Miller, 10:30 AM",
      "Due at Sarah Miller, 10:30 AM",
    ]);
    expect(lines[3]).toMatch(/^On the way to Lockout\W+1042, 10:30 AM$/);
  });

  it('Given a free tech, then "Free until 1:30 PM", or "Free now" with no later job', async () => {
    const until = await rowOf(tech(CARLOS, "Carlos", { freeUntil: at("13:30") }));
    const now = await rowOf(tech(MIKE, "Mike"));

    expect([until.line, now.line]).toEqual(["Free until 1:30 PM", "Free now"]);
  });

  // Spec: agent-os/specs/2026-12-26-0100-team-notes-days-off (B624)
  it("Given a tech on days off, then the line says until when", async () => {
    const off = await rowOf(tech(MIKE, "Mike", { available: false, offUntil: "2027-01-02" }));

    expect(off.line).toBe("Off through Jan 2");
  });

  it('Given a tech who is off, then "Not taking jobs"; off and on a job, the job\'s line adds "not taking new jobs"', async () => {
    const off = await rowOf(tech(MIKE, "Mike", { available: false }));
    const offOnJob = await rowOf(
      tech(DANI, "Dani", { available: false, ...on("on_the_way", "Sarah Miller") }),
    );

    expect(off.line).toBe("Not taking jobs");
    expect(offOnJob.line).toBe("On the way to Sarah Miller, 10:30 AM, not taking new jobs");
  });

  it("Given a tech on a job or with a later one today, then a tap leads to that job; given neither, then the row is no button", async () => {
    const laterStill = { ...lindas, id: "later-still", scheduledAt: at("16:00") };

    const onJob = await rowOf(tech(DANI, "Dani", on("on_the_way", "Sarah Miller")));
    const hasLater = await rowOf(tech(CARLOS, "Carlos", { freeUntil: at("13:30") }), [
      lindas,
      laterStill,
    ]);
    const neither = await rowOf(tech(MIKE, "Mike"));

    expect(onJob.job).toEqual(sarahs);
    expect(hasLater.job).toEqual(lindas);
    expect(neither.job).toBeNull();
  });

  it('Given a removed tech, then the row says "Removed person"', async () => {
    const row = await rowOf(tech(DANI, null));

    expect(row.name).toBe("Removed person");
  });

  it('Given no techs, then the card says "No techs yet"; with `team.manage` the row opens the invite', async () => {
    const { techsCard } = await load();

    const manager = techsCard(board(), viewOf());
    const other = techsCard(board(), viewOf(without("team.manage")));

    expect(manager).toEqual({
      rows: [],
      empty: { title: "No techs yet", href: `/team/invite/${A}` },
    });
    expect(other.empty).toEqual({ title: "No techs yet", href: null });
  });
});

describe("Later today", () => {
  it('Given jobs later today, then each reads "Linda Park, Smart lock install" and "1:30 PM, Carlos"; with no tech, no name', async () => {
    const { laterCard } = await load();
    const open = { ...lindas, id: "open", status: "new", techId: null, techName: null } as const;

    const card = laterCard(board({ today: [lindas, open], totals: totals(2) }), viewOf());

    expect(card.rows.map((row) => [row.title, row.line])).toEqual([
      ["Linda Park, Smart lock install", "1:30 PM, Carlos"],
      ["Linda Park, Smart lock install", "1:30 PM"],
    ]);
    expect(card.empty).toBeNull();
  });

  it('Given no jobs today, then "Nothing booked today", "Press + when a customer calls." and outline rows; without `job.create`, no "Press +"', async () => {
    const { laterCard } = await load();

    const mayCreate = laterCard(board(), viewOf());
    const mayNot = laterCard(board(), viewOf(without("job.create")));

    expect(mayCreate.empty).toEqual({
      title: "Nothing booked today",
      line: "Press + when a customer calls.",
      outline: true,
    });
    expect(mayNot.empty).toEqual({ title: "Nothing booked today", line: null, outline: true });
  });

  it("Given jobs today but none later, then one calm line and no outline rows", async () => {
    const { laterCard } = await load();

    const card = laterCard(board({ openNow: [sarahs], totals: totals(1) }), viewOf());

    expect(card.rows).toEqual([]);
    expect(card.empty).toEqual({ title: expect.any(String), line: null, outline: false });
    expect(card.empty?.title).not.toBe("");
    expect(card.empty?.title).not.toBe("Nothing booked today");
  });
});

describe("Closed today", () => {
  it("Given jobs closed today, then Closed today shows them with the day's money on the band, a canceled one with no amount; given none, no card", async () => {
    const { closedCard } = await load();
    const done = job("e1", { status: "done", amountCents: 18500 });
    const canceled = job("e2", { status: "canceled", customerName: "James Carter" });

    const card = closedCard(board({ closed: [done, canceled], revenueCents: 18500 }), viewOf());
    const none = closedCard(board(), viewOf());

    expect(card?.amount).toMatch(/^\$185(\.00)?$/);
    expect(card?.rows.map((row) => row.title)).toEqual([
      "Sarah Miller, Lockout",
      "James Carter, Lockout",
    ]);
    expect(card?.rows[0]).toMatchObject({
      amount: expect.stringMatching(/^\$185(\.00)?$/),
      href: pastJobRoute(done.id, A),
    });
    expect(card?.rows[1]).toMatchObject({ amount: null, href: null });
    expect(none).toBeNull();
  });
});

describe("a tap", () => {
  it("Given an on a job or later job, when the person may neither open nor cancel it, then there is no tap", async () => {
    const { laterCard } = await load();
    const viewer = without("job.cancel", "team.manage");

    const onJob = await rowOf(tech(DANI, "Dani", on("arrived", "Sarah Miller")), [], viewer);
    const later = laterCard(board({ today: [lindas], totals: totals(1) }), viewOf(viewer));
    const mayOpen = laterCard(board({ today: [lindas], totals: totals(1) }), viewOf());

    expect(onJob.job).toBeNull();
    expect(later.rows[0]?.job).toBeNull();
    expect(mayOpen.rows[0]?.job).toEqual(lindas);
  });
});
