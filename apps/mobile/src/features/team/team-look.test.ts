// Spec: agent-os/specs/2026-12-28-1400-servlex-look ("Customers and Team on the phone", B914): the words of Team and of
// one tech. Where a tech is now, in all its forms, is in packages/shared/src/tech-now.test.ts.
import type { Board, BoardJob, TodayTech } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { BUSINESS, luisInvite, member, NOW, tomInvite, ZONE } from "./fake-team";
import { teamView } from "./team";
import { teamNow, techJobs, techLook, techTabs, waitingLook } from "./team-look";

const DANI = member(1);
const job = (customerName: string, status: BoardJob["status"], scheduledAt: string): BoardJob => ({
  id: customerName,
  number: 1042,
  customerName,
  status,
  urgent: false,
  scheduledAt,
  jobType: { name: "Rekey", icon: "key" },
  techId: DANI.userId,
  techName: "Dani Reyes",
  since: NOW.toISOString(),
  offeredTo: 0,
  amountCents: null,
});
const lucy = job("Lucy Hale", "arrived", "2026-12-23T02:30:00.000Z");
const grace = job("Grace Kim", "accepted", "2026-12-23T04:00:00.000Z");
const alice = job("Alice Wong", "done", "2026-12-22T18:00:00.000Z");
const tech: TodayTech = {
  id: DANI.userId,
  name: DANI.name,
  phone: null,
  available: true,
  now: { job: lucy, start: "2026-12-23T02:30:00.000Z" },
  freeUntil: null,
};
const board = {
  timeZone: ZONE,
  day: "2026-12-22",
  openNow: [lucy],
  today: [grace],
  closed: [alice],
  needsYou: [],
  techs: [tech],
  comingUp: { jobs: [], count: 0 },
  totals: { jobs: 3, done: 1 },
} as unknown as Board;
const now = { board, readAt: NOW };

function rows(parts: Parameters<typeof member>[1] = {}) {
  const data = {
    members: [member(1, parts)],
    invites: [luisInvite(), tomInvite()],
    businessName: null,
  };
  const read = { data, errorCode: null, isPending: false };
  const view = teamView({ read, now: NOW, canOpen: true, businessId: BUSINESS });
  if (view.kind !== "ready" || !view.techs || !view.waiting) throw new Error("no team");
  const [row] = view.techs.rows;
  if (!row) throw new Error("no tech");
  return { row, waiting: view.waiting.rows, count: view.count };
}

describe("Team", () => {
  it("Given a tech at work with another job today, then the line says both and the step has its color", () => {
    expect(techLook(rows().row, teamNow(now))).toEqual({
      title: "Dani Reyes",
      avatar: "Dani Reyes",
      line: "At Lucy Hale's, 1 more today",
      end: { top: "Arrived", topColor: "arrived" },
    });
  });

  it("Given no board, then the line keeps the phone", () => {
    expect(techLook(rows().row, teamNow(null))).toMatchObject({ line: "512-555-0142" });
    expect(techLook(rows().row, teamNow(null)).end).toBeUndefined();
  });

  it("Given no board and a tech off today, then the line keeps the days off", () => {
    const off = { ...rows().row, line: "Off until Friday" };
    expect(techLook(off, teamNow(null))).toMatchObject({ line: "Off until Friday" });
  });

  it("Given a tech who is turned off, then the row says that, not where they are", () => {
    expect(techLook(rows({ active: false }).row, teamNow(now)).line).toMatch(/^Turned off/);
  });

  it("Given invites that wait, then each says how long its link works and has Send again; one that ran out says so in orange", () => {
    const [luis, tom] = rows().waiting;
    if (!luis || !tom) throw new Error("no invites");

    expect(waitingLook(luisInvite(), luis, NOW)).toEqual({
      title: "Luis Perez",
      line: "The link works 7 more days",
      action: { label: "Send again", spoken: "Send Luis Perez's invite again" },
    });
    expect(waitingLook(tomInvite(), tom, NOW)).toMatchObject({
      line: "The link expired",
      lineColor: "needsTech",
    });
  });
});

describe("one tech", () => {
  it("Given a person who may not see every job or the days off, then those parts are not there", () => {
    expect(techTabs({ jobs: true, daysOff: true })).toEqual(["jobs", "money", "daysOff", "more"]);
    expect(techTabs({ jobs: false, daysOff: false })).toEqual(["money", "more"]);
  });

  it("Given their jobs of today, then the open ones come by their time and the done ones last", () => {
    const jobs = techJobs(DANI.userId, {
      board: { ...board, today: [grace], openNow: [lucy] },
      readAt: NOW,
    });

    expect(jobs.map(({ words }) => [words.title, words.end])).toEqual([
      ["Lucy Hale", { top: "8:30 PM", under: "Arrived", underColor: "arrived" }],
      ["Grace Kim", { top: "10:00 PM", under: "Accepted", underColor: "accepted" }],
      ["Alice Wong", { top: "12:00 PM", under: "Done", underColor: "done" }],
    ]);
    expect(techJobs("someone else", now)).toEqual([]);
  });
});
