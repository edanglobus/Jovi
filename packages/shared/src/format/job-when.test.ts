// Spec: agent-os/specs/2027-01-02-0800-built-app-review (B1014, B1016)
import { describe, expect, it } from "vitest";
import { inLine } from "./in-line";
import { jobWhen } from "./job-when";

const look = {
  now: new Date("2027-01-02T04:30:00.000Z"),
  timeZone: "America/New_York",
  locale: "en-US",
  words: { today: "Today", tomorrow: "Tomorrow" },
};

describe("jobWhen", () => {
  // It is still Friday, January 1 in New York.
  it.each([
    ["2027-01-02T01:15:00.000Z", "Today, 8:15 PM"],
    ["2027-01-02T13:00:00.000Z", "Tomorrow, 8:00 AM"],
    ["2027-01-03T14:00:00.000Z", "Sunday, 9:00 AM"],
    ["2027-01-07T19:00:00.000Z", "Thursday, 2:00 PM"],
    ["2027-01-08T19:00:00.000Z", "Friday, January 8, 2:00 PM"],
    ["2026-12-31T19:00:00.000Z", "Thursday, December 31, 2:00 PM"],
  ])("Given a job at %s, then its day is said as people do: %s", (at, words) => {
    expect(jobWhen(at, look)).toBe(words);
  });
});

describe("inLine", () => {
  it("Given a job type in the middle of a line, then it starts small, unless it is short for something", () => {
    expect(["Rekey", "AC repair", "תיקון"].map(inLine)).toEqual(["rekey", "AC repair", "תיקון"]);
  });
});
