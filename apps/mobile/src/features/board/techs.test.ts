// Spec: agent-os/specs/2026-12-24-0040-phone-today-v4 (B352, "Your techs"; Coming up is B762).
//
// Assumed door (`./techs`), each takes (board, { now, businessId, businesses, me }):
//   techsCard   { rows: { id, name, line, job }[], empty: { title, href } | null }
// `job`: whose Job actions a tap opens; null: the row is no button.
import type { TodayTech } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import {
  A,
  at,
  board,
  CARLOS,
  DANI,
  lindas,
  MIKE,
  roles,
  sarahs,
  tech,
  viewOf,
  without,
} from "../../../test/board.fake";

const load = () => import("./techs");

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

describe("Coming up", () => {
  const tomorrow = { ...lindas, scheduledAt: at("13:30", "2026-12-23") };
  const nextWeek = { ...sarahs, id: "next-week", scheduledAt: at("13:30", "2026-12-29") };

  it('Given jobs after today, then Coming up lists each as "Tomorrow, 1:30 PM, Carlos" or "Tue, Dec 29, 1:30 PM, Carlos"; past the listed ones "2 more"', async () => {
    const { comingUpCard } = await load();

    const card = comingUpCard(
      board({ comingUp: { jobs: [tomorrow, nextWeek], count: 4 } }),
      viewOf(),
    );

    expect(card?.rows.map((row) => [row.title, row.line])).toEqual([
      ["Linda Park, Smart lock install", "Tomorrow, 1:30 PM, Carlos"],
      ["Sarah Miller, Lockout", "Tue, Dec 29, 1:30 PM, Dani"],
    ]);
    expect(card?.rows[0]?.job).toEqual(tomorrow);
    expect(card?.count).toBe(4);
    expect(card?.more).toBe("2 more");
  });

  it("Given every one is listed, then no line says more", async () => {
    const { comingUpCard } = await load();

    const card = comingUpCard(board({ comingUp: { jobs: [tomorrow], count: 1 } }), viewOf());

    expect(card?.more).toBeNull();
  });

  it("Given none, then there is no Coming up card", async () => {
    const { comingUpCard } = await load();

    expect(comingUpCard(board(), viewOf())).toBeNull();
  });
});

describe("a tap", () => {
  it("Given a tech's job, when the person may neither open nor cancel it, then there is no tap", async () => {
    const viewer = without("job.cancel", "team.manage");

    const onJob = await rowOf(tech(DANI, "Dani", on("arrived", "Sarah Miller")), [], viewer);

    expect(onJob.job).toBeNull();
  });
});

// Spec: agent-os/specs/2026-12-26-1930-today-shows-waiting-jobs (B764).
describe("Do it now on the board", () => {
  const ahead = { ...lindas, scheduledAt: at("13:30", "2026-12-29") };
  const full = board({ comingUp: { jobs: [ahead], count: 1 } });

  it("Given a job of a later day, then its row has Do it now with its day and time", async () => {
    const { comingUpCard } = await load();

    expect(comingUpCard(full, viewOf())?.rows[0]?.now).toEqual({
      businessId: A,
      id: ahead.id,
      title: "Linda Park, Smart lock install",
      tech: { id: CARLOS, name: "Carlos" },
      planned: "Tue, Dec 29, 1:30 PM",
    });
  });

  it("Given no rights to edit jobs, then there is no button", async () => {
    const { comingUpCard } = await load();

    expect(comingUpCard(full, viewOf(without("job.create")))?.rows[0]?.now).toBeNull();
  });
});
