// Spec: agent-os/specs/2027-01-02-1000-clock-choice
import { afterEach, describe, expect, it } from "vitest";
import { jobCopyText } from "../job-copy";
import { createClockStore, hourSpan, hourText, minuteText, shortMinuteText } from "./clock";
import { formatDate, formatTime } from "./date";

const NY = { locale: "en-US", timeZone: "America/New_York" };
/** 2:30 PM, 9:05 AM and midnight in New York. */
const [AFTERNOON, MORNING, MIDNIGHT] = [
  "2026-12-22T19:30:00Z",
  "2026-12-22T14:05:00Z",
  "2026-12-22T05:00:00Z",
];

function memory(saved?: string) {
  const words = new Map(saved ? [["jovi.clock", saved]] : []);
  return {
    getItem: (key: string) => words.get(key) ?? null,
    setItem: (key: string, word: string) => void words.set(key, word),
  };
}
const refuse = () => {
  throw new Error("No storage here");
};

// The choice is the whole app's, so each test leaves it as it was.
afterEach(() => void createClockStore(memory()));

describe("the clock choice", () => {
  it("Given nobody picked, or a word this version does not know, then times read as before", () => {
    const shown = [undefined, "36"].map((saved) => {
      const store = createClockStore(memory(saved));
      return [store.choice(), formatTime(AFTERNOON, NY), hourText(14)];
    });

    expect(shown).toEqual([
      ["12", "2:30 PM", "2 PM"],
      ["12", "2:30 PM", "2 PM"],
    ]);
  });

  it("Given 24-hour is picked, then every time follows at once, the next start has it, and AM/PM brings today back", () => {
    const storage = memory();
    const store = createClockStore(storage);

    store.pick("24");
    const picked = formatTime(AFTERNOON, NY);
    const again = createClockStore(storage);
    const reopened = formatTime(AFTERNOON, NY);
    again.pick("12");

    expect([picked, reopened, formatTime(AFTERNOON, NY)]).toEqual(["14:30", "14:30", "2:30 PM"]);
  });

  it("Given a storage that refuses, then a pick still works", () => {
    createClockStore({ getItem: refuse, setItem: refuse }).pick("24");

    expect(formatTime(AFTERNOON, NY)).toBe("14:30");
  });

  it("Given 24-hour, then hours have two digits, midnight is 00:00, and a date keeps its words", () => {
    createClockStore(memory("24"));

    expect([MORNING, MIDNIGHT].map((at) => formatTime(at, NY))).toEqual(["09:05", "00:00"]);
    expect(formatDate(AFTERNOON, NY)).toBe("Dec 22, 2026, 14:30");
    expect(formatDate(AFTERNOON, { ...NY, show: "monthDayTime" })).toBe("Dec 22, 14:30");
    expect(formatDate(AFTERNOON, { ...NY, show: "date" })).toBe("Dec 22, 2026");
  });

  it("Given a job copied to paste in a chat, then it has AM or PM in both clocks", () => {
    createClockStore(memory("24"));

    const text = jobCopyText({
      jobType: "Rekey",
      number: 1042,
      scheduledAt: AFTERNOON,
      timeZone: NY.timeZone,
      name: null,
      phone: null,
      address: null,
    });

    expect(text).toContain("2:30 PM");
  });
});

describe("hours and minutes of a day", () => {
  const read = () => ({
    minutes: [0, 545, 720, 880].map(minuteText),
    short: [0, 880].map(shortMinuteText),
    hours: [0, 9, 12, 24].map(hourText),
    spans: [hourSpan(16, 20), hourSpan(11, 13), hourSpan(22, 24)],
  });

  it("Given AM/PM, then the half is said once when both ends share it", () => {
    expect(read()).toEqual({
      minutes: ["12:00 AM", "9:05 AM", "12:00 PM", "2:40 PM"],
      short: ["12:00", "2:40"],
      hours: ["12 AM", "9 AM", "12 PM", "12 AM"],
      spans: [
        { from: "4", to: "8 PM" },
        { from: "11 AM", to: "1 PM" },
        { from: "10 PM", to: "12 AM" },
      ],
    });
  });

  it("Given 24-hour, then there is no half", () => {
    createClockStore(memory("24"));

    expect(read()).toEqual({
      minutes: ["00:00", "09:05", "12:00", "14:40"],
      short: ["00:00", "14:40"],
      hours: ["00:00", "09:00", "12:00", "00:00"],
      spans: [
        { from: "16:00", to: "20:00" },
        { from: "11:00", to: "13:00" },
        { from: "22:00", to: "00:00" },
      ],
    });
  });
});
