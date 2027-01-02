// Spec: agent-os/specs/2026-12-28-1400-servlex-look ("Customers and Team on the phone", B914; web B915): where each
// tech is now, in the same words on web and phone. Now is noon on Monday Dec 28 2026 in New York time.
import { describe, expect, it } from "vitest";
import type { Board, BoardJob, TodayTech } from "./contract/jobs";
import { dayTexts } from "./day-card";
import { createTranslator } from "./i18n/translator";
import { stepTexts } from "./job-steps";
import { techsNow } from "./tech-now";

const t = createTranslator({ locale: "en-US", texts: { ...dayTexts, ...stepTexts } });
const at = (clock: string) => new Date(`2026-12-28T${clock}:00-05:00`).toISOString();
const NOW = new Date(at("12:00"));
const span = (since: string) => `${(NOW.getTime() - Date.parse(since)) / 60_000} min`;

const job = (customerName: string | null, parts: Partial<BoardJob> = {}): BoardJob => ({
  id: customerName ?? "nobody",
  number: 1042,
  customerName,
  status: "accepted",
  urgent: false,
  scheduledAt: at("11:35"),
  jobType: { name: "Lockout", icon: "key" },
  techId: "mike",
  techName: "Mike Reyes",
  since: at("07:00"),
  offeredTo: 0,
  amountCents: null,
  ...parts,
});
const tech = (parts: Partial<TodayTech> = {}): TodayTech => ({
  id: "mike",
  name: "Mike Reyes",
  phone: null,
  available: true,
  now: null,
  freeUntil: null,
  ...parts,
});
const board = (one: TodayTech, parts: Partial<Board> = {}) =>
  ({
    timeZone: "America/New_York",
    day: "2026-12-28",
    openNow: [],
    today: [],
    closed: [],
    needsYou: [],
    needsYouCount: 0,
    unpaid: null,
    comingUp: { jobs: [], count: 0 },
    techs: [one],
    totals: {
      jobs: 0,
      done: 0,
      inProgress: 0,
      bookedCents: 0,
      techsOweCents: null,
      leftCents: null,
    },
    revenueCents: 0,
    settleUpOn: "2027-01-01",
    ...parts,
  }) as Board;
const nowOf = (one: TodayTech, parts?: Partial<Board>) => {
  const now = techsNow(board(one, parts), NOW, { t, span }).get(one.id);
  return [now?.line, now?.step?.color, now?.step?.words, now?.saysOff];
};
const on = (one: BoardJob) => ({ job: one, start: at("11:35") });

describe("where a tech is now", () => {
  it("Given a tech at work, then the line says where and the step has its color", () => {
    const lucy = job("Lucy Hale", { status: "arrived" });
    const owen = job("Owen Clark", { status: "on_the_way" });

    expect(nowOf(tech({ now: on(lucy) }))).toEqual(["At Lucy Hale's", "arrived", "Arrived", false]);
    expect(nowOf(tech({ now: on(owen) })).slice(1)).toEqual(["onTheWay", "On the way", false]);
  });

  it("Given a tech between jobs, then it says when the next one is; with none ahead, that they are free", () => {
    const next = nowOf(tech({ freeUntil: at("13:00") }));

    expect(next).toEqual(["Next at 1:00 PM", "accepted", "Accepted", false]);
    expect(nowOf(tech())).toEqual([t("day.tech.freeNow"), undefined, undefined, false]);
  });

  it("Given a tech who is off, then the line says until when, and no step", () => {
    const off = nowOf(tech({ available: false, offUntil: "2026-12-30", freeUntil: at("13:00") }));

    expect(off).toEqual(["Off through Dec 30", undefined, undefined, true]);
  });

  it("Given a tech at one job and late to another, then the line names the one they are late to, and how late is said once, in red", () => {
    const lucy = job("Lucy Hale", { status: "arrived" });
    const owen = job("Owen Clark");
    const late = { reason: "late", job: owen, lateSince: at("11:35"), techPhone: null } as const;

    const now = nowOf(tech({ now: on(lucy) }), { openNow: [lucy, owen], needsYou: [late] });

    expect(now).toEqual(["Late to Owen", "late", "25 min late", false]);
  });
});
