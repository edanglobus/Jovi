// Spec: agent-os/specs/2026-12-24-0040-phone-today-v4 (B352, "Job actions and cancel"): every taken job
// that is still open can be reached from Today, so it can be canceled.
import type { BoardJob, TodayItem } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import {
  at,
  board,
  DANI,
  james,
  job,
  kevins,
  lindas,
  ME,
  MIKE,
  roles,
  sarahs,
  tech,
  viewOf,
} from "../../../test/board.fake";
import { jobsBehind } from "./open-jobs";

const yesterday = { scheduledAt: at("16:00", "2026-12-21"), status: "arrived" } as const;
const mikes = { techId: MIKE, techName: "Mike" };
const old1 = job("d1", { ...yesterday, ...mikes });
const old2 = job("d2", yesterday);
/** Dani arrived there and then set off to Sarah. */
const second = job("d3", { status: "arrived", scheduledAt: at("08:00") });
const needsYou: TodayItem[] = [
  { reason: "late", job: james, lateSince: at("09:00"), techPhone: null },
  { reason: "no_tech", job: kevins },
  { reason: "not_closed", job: old1, jobs: 2, sinceDay: "2026-12-21", techName: null },
];
const today = board({
  needsYou,
  openNow: [kevins, old1, old2, second, james, sarahs],
  today: [lindas],
  techs: [tech(DANI, "Dani", { now: { job: sarahs, start: at("10:30") } })],
});
const owner = viewOf();
const ids = (jobs: BoardJob[]) => jobs.map(({ id }) => id);

describe("the jobs behind a row", () => {
  it("Given 2 jobs not closed, when the row is tapped, then Job actions is about the oldest and lists the other one", () => {
    const jobs = jobsBehind(old1, today, owner);

    expect(ids(jobs)).toEqual([old1.id, old2.id]);
  });

  it("Given a tech who is on a job with a second one still open, when the tech is tapped, then Job actions lists that one too", () => {
    const jobs = jobsBehind(sarahs, today, owner);

    expect(ids(jobs)).toEqual([sarahs.id, old2.id, second.id]);
  });

  it("Given any board, then each open job of a tech is behind some row, and one with no tech or with a row of its own is not listed again", () => {
    const rows = [james, old1, sarahs, lindas].map((one) => ids(jobsBehind(one, today, owner)));

    expect(new Set(rows.flat())).toEqual(new Set(ids([james, old1, old2, second, sarahs, lindas])));
    expect(rows[3]).toEqual([lindas.id]);
  });

  it("Given a job not closed whose time was never set, then it is listed with the others", () => {
    const noTime = { ...old2, scheduledAt: null };

    const jobs = jobsBehind(old1, { ...today, openNow: [old1, noTime] }, owner);

    expect(ids(jobs)).toEqual([old1.id, noTime.id]);
  });

  it("Given another open job the person may neither open nor cancel, then it is not listed; their own is", () => {
    const mine = job("d4", { ...yesterday, techId: ME, techName: "Edan" });
    const mineToo = job("d5", { ...yesterday, techId: ME, techName: "Edan" });
    const open = {
      ...today,
      needsYou: [{ ...needsYou[2], job: mine } as TodayItem],
      openNow: [mine, old2, mineToo],
    };

    const listed = (actions: string[]) => ids(jobsBehind(mine, open, viewOf(roles(actions))));

    expect(listed(["job.view_all", "job.update_status"])).toEqual([mine.id, mineToo.id]);
    expect(listed(["job.view_all", "job.cancel"])).toEqual([mine.id, old2.id, mineToo.id]);
  });
});
