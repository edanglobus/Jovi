// Spec: agent-os/specs/2026-12-28-1400-servlex-look (Today, the owner; B899, B904): what the blue card says.
// Which thing matters most is owner-day.test.ts. Now is noon in New York on Monday, December 28 2026.
import { describe, expect, it } from "vitest";
import type { Board, BoardJob } from "./contract/jobs";
import { createTranslator, dayCardWords, dayMoneyText, dayTexts, dayTypeAndPlace } from "./index";
import type { DayJob, OwnerDay } from "./owner-day";

const t = createTranslator({ locale: "en-US", texts: dayTexts });
const at = (clock: string, day = "2026-12-28") =>
  new Date(`${day}T${clock}:00-05:00`).toISOString();

const job = (parts: Partial<BoardJob> = {}): BoardJob => ({
  id: "0193b6a0-7c00-7000-8000-000000000001",
  number: 1042,
  customerName: "Owen Clark",
  status: "accepted",
  urgent: false,
  scheduledAt: at("14:15"),
  jobType: { name: "Lockout", icon: "key" },
  techId: "0193b6a0-7c00-7000-8000-0000000000a1",
  techName: "Chris Lane",
  since: at("11:00"),
  offeredTo: 0,
  amountCents: null,
  address: "61 Baltusrol Way, Springfield, NJ 07081",
  ...parts,
});
const dayJob = (parts: Partial<BoardJob> = {}, rest: Partial<DayJob> = {}): DayJob => ({
  job: job(parts),
  step: "accepted",
  isMine: false,
  late: null,
  ...rest,
});

const words = (now: OwnerDay["now"], { worksAlone = false, noJobsLine = "", needs = 0 } = {}) =>
  dayCardWords({
    board: {
      day: "2026-12-28",
      timeZone: "America/New_York",
      totals: { bookedCents: 157550 },
      needsYou: Array.from({ length: needs }, () => ({ reason: "question" })),
    } as Board,
    day: { now, worksAlone } as OwnerDay,
    now: new Date(at("12:00")),
    name: "Sam",
    ...(noJobsLine && { noJobsLine }),
    tools: { t, span: () => "25 min", personName: (name) => name || "Removed person" },
  });

describe("what the blue card says", () => {
  it("Given a late tech with a phone, then it names who, how late and offers a call; the reader's own late job opens", () => {
    const late = { since: at("11:35"), phone: "+15125550142" };

    const other = words({ kind: "late", job: dayJob({ scheduledAt: at("11:35") }, { late }) });
    const own = words({ kind: "late", job: dayJob({}, { late, isMine: true }) });

    expect(other).toMatchObject({
      title: "Chris is 25 min late",
      line: "Owen Clark, 11:35 AM",
      act: { kind: "call", phone: "+15125550142" },
    });
    expect(own).toMatchObject({ title: "You're 25 min late", act: { kind: "open" } });
  });

  // Spec: agent-os/specs/2027-01-01-2030-qa-new-look (B993)
  it("Given calm jobs, then nothing needs the owner; with a tech's question or a balance under the card, no job does", () => {
    const underWay = { kind: "underWay", jobs: 1 } as const;

    expect(words(underWay).title).toBe("Nothing needs you now");
    expect(words(underWay, { needs: 1 }).title).toBe("No job needs you now");
  });

  it("Given jobs with no tech, then it says when the first one is, with its day when that is not today, or how long it has waited", () => {
    const line = (...jobs: DayJob[]) => words({ kind: "needsTech", jobs }).line;

    expect(line(dayJob(), dayJob())).toBe("The first is at 2:15 PM");
    expect(line(dayJob({ scheduledAt: at("09:00", "2026-12-29") }))).toBe(
      "It is on Dec 29 at 9:00 AM",
    );
    expect(line(dayJob({ scheduledAt: null }))).toBe("It has waited 25 min");
  });

  it("Given the morning, then it greets by name and says how many jobs still need a tech, never to a business of one", () => {
    const now: OwnerDay["now"] = { kind: "morning", jobs: 6, needTech: [dayJob()] };

    expect(words(now)).toMatchObject({
      title: "Good morning, Sam",
      line: "6 jobs, 1 still needs a tech",
      act: { kind: "assign" },
    });
    expect(words(now, { worksAlone: true })).toEqual({
      title: "Good morning, Sam",
      line: "6 jobs today",
    });
  });

  it("Given a business of one, then no words about a tech", () => {
    const { title } = words({ kind: "needsTech", jobs: [dayJob()] }, { worksAlone: true });

    expect(title).toBe("1 job isn't taken yet");
  });

  it("Given jobs left open, then it says since when", () => {
    const line = (sinceDay: string) => words({ kind: "notClosed", jobs: 2, sinceDay }).line;

    expect(line("2026-12-27")).toBe("From yesterday");
    expect(line("2026-12-24")).toMatch(/^From .*24/);
  });

  it("Given a removed tech or a removed customer, then no name is made up", () => {
    const late = { since: at("11:35"), phone: null };
    const { title, line } = words({
      kind: "late",
      job: dayJob({ techName: null, customerName: null }, { late }),
    });

    expect(title).toBe("Removed person is 25 min late");
    expect(line).toBe("Lockout, 2:15 PM");
    expect(dayTypeAndPlace(job({ customerName: null }))).not.toContain("Lockout");
  });

  it("Given money with cents, then the cents show", () => {
    expect([dayMoneyText(157500), dayMoneyText(157550)]).toEqual(["$1,575", "$1,575.50"]);
    expect(words({ kind: "allDone", jobs: 8 })).toEqual({
      title: "No jobs ahead",
      line: "8 jobs done, $1,575.50 in all",
    });
    expect(words({ kind: "allDone", jobs: 1 }).line).toBe("1 job done, $1,575.50 in all");
  });
});
