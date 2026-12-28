// Spec: agent-os/specs/2026-12-28-1400-servlex-look (B902), "The job page": the step line and History.
import type { JobTimelineEntry } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { historyEvents } from "./history";
import { jobLine, stepTimes } from "./job-line";
import { whenWords } from "./when";

const zone = { timeZone: "America/Chicago", now: new Date("2026-12-28T20:30:00Z") };
const step = (
  fromStatus: JobTimelineEntry["fromStatus"],
  toStatus: JobTimelineEntry["toStatus"],
  at: string,
  byName: string | null = null,
): JobTimelineEntry => ({ fromStatus, toStatus, at, byName });

const added = step(null, "new", "2026-12-28T14:12:00Z", "Sam Cole");
const saidYes = step("new", "accepted", "2026-12-28T15:15:00Z", "Dana Stone");
const left = step("accepted", "on_the_way", "2026-12-28T18:40:00Z", "Dana Stone");
const there = step("on_the_way", "arrived", "2026-12-28T19:04:00Z", "Dana Stone");
const closed = step("arrived", "done", "2026-12-28T20:10:00Z", "Dana Stone");

describe("the step line", () => {
  it("Given each step, then the dot is the next step and passed steps have their time", () => {
    const lineOf = (status: JobTimelineEntry["toStatus"], ...timeline: JobTimelineEntry[]) =>
      jobLine(status, stepTimes(timeline), zone);

    const accepted = lineOf("accepted", added, saidYes);
    expect(accepted?.passed).toBe(1);
    expect(accepted?.steps.map(({ label, time }) => [label, time])).toEqual([
      ["Accepted", "9:15"],
      ["On the way", undefined],
      ["Arrived", undefined],
      ["Done", undefined],
    ]);
    expect(accepted?.label).toBe("Accepted at 9:15 AM. Next: On the way");
    expect(lineOf("on_the_way", added, saidYes, left)?.passed).toBe(2);
    expect(lineOf("arrived", added, saidYes, left, there)?.passed).toBe(3);
    const done = lineOf("done", added, saidYes, left, there, closed);
    expect(done?.passed).toBe(4);
    expect(done?.label).toBe("Done at 2:10 PM");
  });

  it("Given a job nobody has, or a canceled one, then there is no line", () => {
    expect(jobLine("new", [], zone)).toBeNull();
    expect(jobLine("offered", [], zone)).toBeNull();
    expect(jobLine("canceled", [], zone)).toBeNull();
  });

  it("Given a job that moved to another tech, then the times of the tech before are gone", () => {
    const again = step("on_the_way", "accepted", "2026-12-28T19:30:00Z", "Sam Cole");
    expect(stepTimes([added, saidYes, left, again])).toEqual([{ to: "accepted", at: again.at }]);
  });

  it("Given a step passed on another day, then its day shows, not a time that looks like today's", () => {
    const before = step("new", "accepted", "2026-12-26T15:15:00Z", "Dana Stone");
    const line = jobLine("accepted", stepTimes([added, before]), zone);
    expect(line?.steps[0]?.time).toBe("Dec 26");
    expect(line?.label).toBe("Accepted on Dec 26. Next: On the way");
  });

  it("Given an older copy with no times, then the line still shows how far the job is", () => {
    const line = jobLine("arrived", [], zone);
    expect(line?.passed).toBe(3);
    expect(line?.label).toBe("Arrived. Next: Done");
  });
});

describe("History", () => {
  const titles = (timeline: JobTimelineEntry[], techName: string | null = "Dana Stone") =>
    historyEvents(timeline, techName, zone).map(({ title }) => title);

  it("Given a closed job, then the newest is first, with who did it, when and its step's color", () => {
    const events = historyEvents([added, saidYes, left, there, closed], "Dana Stone", zone);
    expect(events.map(({ title, time, color }) => [title, time, color])).toEqual([
      ["Dana closed the job", "2:10 PM", "done"],
      ["Dana arrived", "1:04 PM", "arrived"],
      ["Dana is on the way", "12:40 PM", "onTheWay"],
      ["Dana said yes", "9:15 AM", "accepted"],
      ["Sam added the job", "8:12 AM", "needsTech"],
    ]);
  });

  it("Given the office gave the job to a tech, then it says who gave it to whom", () => {
    const given = step("new", "accepted", "2026-12-28T15:15:00Z", "Sam Cole");
    expect(titles([added, given])).toEqual(["Sam gave it to Dana", "Sam added the job"]);
    // Before the last one nobody can tell who got it.
    expect(titles([added, given, saidYes])[1]).toBe("Accepted, Sam");
  });

  it("Given a person who left, then no name shows and the step still does", () => {
    const nobody = [added, saidYes, left, there, closed].map((one) => ({ ...one, byName: null }));
    expect(titles(nobody, null)).toEqual([
      "Done",
      "Arrived",
      "On the way",
      "Accepted",
      "The job was added",
    ]);
  });

  it("Given a job a tech added, one that came back, was sent out and was canceled, then each says so", () => {
    const own = step(null, "accepted", "2026-12-28T14:12:00Z", "Dana Stone");
    const back = step("accepted", "new", "2026-12-28T15:20:00Z", "Dana Stone");
    const sent = step("new", "offered", "2026-12-28T15:21:00Z", "Sam Cole");
    const canceled = step("offered", "canceled", "2026-12-28T16:00:00Z", "Sam Cole");
    expect(titles([own, back, sent, canceled], null)).toEqual([
      "Sam canceled the job",
      "Offered to techs",
      "Needs a tech again",
      "Dana added the job",
    ]);
  });

  it("Given a step on another day, then the day stands before its time", () => {
    const before = { ...added, at: "2026-12-26T14:12:00Z" };
    expect(historyEvents([before], null, zone)[0]?.time).toBe("Dec 26, 8:12 AM");
  });
});

describe("when a job is", () => {
  it("Given today, tomorrow or another day, then the day is a word a person says", () => {
    expect(whenWords("2026-12-28T20:10:00Z", zone)).toBe("Today, 2:10 PM");
    expect(whenWords("2026-12-29T20:10:00Z", zone)).toBe("Tomorrow, 2:10 PM");
    expect(whenWords("2026-12-31T20:10:00Z", zone)).toBe("Thu, Dec 31, 2:10 PM");
  });
});
