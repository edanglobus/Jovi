import type { Calendar } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { getCalendar } from "./get-calendar";

const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";

const calendar: Calendar = {
  timeZone: "America/New_York",
  from: "2026-12-14",
  days: 7,
  techs: [],
  jobs: [],
};

describe("getCalendar", () => {
  it("given a business and days, when the calendar is read, then the repo's calendar comes back for that caller, business, days and choice of canceled jobs", async () => {
    const asked: unknown[][] = [];
    const read = getCalendar({
      calendars: {
        read: async (...args) => {
          asked.push(args);
          return calendar;
        },
      },
    });

    const answer = await read(OLIVE, BUSINESS, "2026-12-14", 7, true);

    expect(answer).toEqual(calendar);
    expect(asked).toEqual([[OLIVE, BUSINESS, "2026-12-14", 7, true]]);
  });
});
