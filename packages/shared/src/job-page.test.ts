// Spec: agent-os/specs/2026-12-28-1400-servlex-look (The job page; B902, B905): what both apps say on a job's
// page. The step line and History have their hard cases in the phone's job-page.test.ts, through its translator.
import { describe, expect, it } from "vitest";
import type { JobTimelineEntry } from "./contract/jobs";
import {
  closedJobLine,
  closedJobZone,
  createTranslator,
  dayTexts,
  jobHistoryEvents,
  jobLine,
  jobPageTexts,
  jobStepTimes,
  jobTimeOrDay,
  jobWhenText,
  stepTexts,
} from "./index";

const t = createTranslator({
  locale: "en-US",
  texts: { ...dayTexts, ...stepTexts, ...jobPageTexts },
});
const zone = { timeZone: "America/Chicago", now: new Date("2026-12-28T20:30:00Z") };
const step = (
  fromStatus: JobTimelineEntry["fromStatus"],
  toStatus: JobTimelineEntry["toStatus"],
  at: string,
  byName: string | null = null,
): JobTimelineEntry => ({ fromStatus, toStatus, at, byName });
const timeline = [
  step(null, "new", "2026-12-28T14:12:00Z", "Sam Cole"),
  step("new", "accepted", "2026-12-28T15:15:00Z", "Sam Cole"),
  step("accepted", "done", "2026-12-28T20:10:00Z", "Dana Stone"),
];
const createdAt = "2026-12-28T14:12:00Z";

describe("a job's page, in words", () => {
  it("Given a time, then it says the day as a person would", () => {
    expect(jobWhenText("2026-12-28T20:10:00Z", zone, t)).toBe("Today, 2:10 PM");
    expect(jobWhenText("2026-12-29T20:10:00Z", zone, t)).toBe("Tomorrow, 2:10 PM");
    expect(jobWhenText("2026-12-31T20:10:00Z", zone, t)).toBe("Thu, Dec 31, 2:10 PM");
    expect(jobTimeOrDay("2026-12-26T20:10:00Z", zone)).toBe("Dec 26, 2:10 PM");
  });

  it("Given a closed job opened days later, then its own day is its today", () => {
    const later = closedJobZone({ timeline, createdAt }, zone.timeZone);
    expect(closedJobLine({ timeline }, later, t)).toBe("Closed today, 2:10 PM, by Dana Stone");
    const notPaid = { amountCents: null, taxBasisPoints: null, taxCents: null, totalCents: null };
    expect(closedJobLine({ timeline, notPaid }, later, t)).toBe(
      "Not paid, closed today, 2:10 PM, by Dana Stone",
    );
    expect(jobLine("done", jobStepTimes(timeline), later, t)?.steps[3]?.time).toBe("2:10");
  });

  it("Given a canceled job, then the line says when, and who canceled it", () => {
    const canceled = [
      ...timeline.slice(0, 2),
      step("accepted", "canceled", "2026-12-28T20:10:00Z", "Sam Cole"),
    ];
    const later = closedJobZone({ timeline: canceled, createdAt }, "America/Chicago");
    expect(closedJobLine({ timeline: canceled }, later, t)).toBe(
      "Canceled today, 2:10 PM, by Sam Cole",
    );
    const noName = canceled.map((one) => ({ ...one, byName: null }));
    expect(closedJobLine({ timeline: noName }, later, t)).toBe("Canceled today, 2:10 PM");
  });

  it("Given History, then who gave it to whom shows, and a person who left has no name", () => {
    const titles = (byName?: null) =>
      jobHistoryEvents(
        {
          timeline: timeline.map((one) => (byName === null ? { ...one, byName } : one)),
          techName: "Dana Stone",
        },
        zone,
        t,
      ).map(({ title }) => title);
    expect(titles()).toEqual(["Dana closed the job", "Sam gave it to Dana", "Sam added the job"]);
    expect(titles(null)).toEqual(["Done", "Accepted", "The job was added"]);
  });
});
