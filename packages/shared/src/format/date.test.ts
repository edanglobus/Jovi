import { describe, expect, it } from "vitest";
import { formatDate, formatDay, formatLongDay, formatTime, weekdayName } from "./date";

// ICU puts a narrow no-break space before AM/PM; compare with plain spaces.
const plain = (text: string) => text.replace(/\u202f/g, " ");

describe("formatDate", () => {
  const at = "2026-12-14T03:00:00.000Z";

  it("given a UTC time and a business time zone, when formatted, then it shows that zone's date and time", () => {
    expect(plain(formatDate(at, { locale: "en-US", timeZone: "America/New_York" }))).toBe(
      "Dec 13, 2026, 10:00 PM",
    );
    expect(formatDate(at, { locale: "en-US", timeZone: "America/New_York", show: "date" })).toBe(
      "Dec 13, 2026",
    );
    expect(
      plain(formatDate(at, { locale: "en-US", timeZone: "America/New_York", show: "time" })),
    ).toBe("10:00 PM");
    expect(
      plain(formatDate(new Date(at), { locale: "en-US", timeZone: "UTC", show: "time" })),
    ).toBe("3:00 AM");
  });

  it("given a business day and weekdayDate, when formatted, then it shows the short weekday and the date", () => {
    expect(
      formatDate("2026-12-15T12:00:00Z", { locale: "en-US", timeZone: "UTC", show: "weekdayDate" }),
    ).toBe("Tue, Dec 15, 2026");
  });

  it("given a time zone that does not exist, when formatted, then it throws", () => {
    expect(() => formatDate(at, { locale: "en-US", timeZone: "Mars/Base" })).toThrow();
  });

  it("given a UTC time, when formatTime runs, then it shows the business zone's time with plain spaces", () => {
    expect(formatTime(at, { locale: "en-US", timeZone: "America/New_York" })).toBe("10:00 PM");
  });
});

// B195: the settle-up day's words. Spec: agent-os/specs/2026-12-21-0630-settle-up-day
describe("formatDay and weekdayName (B195)", () => {
  it('Given Dec 25, 2026, when shown, then it reads "Fri, Dec 25"', () => {
    expect(formatDay("2026-12-25", "en-US")).toBe("Fri, Dec 25");
  });

  it('Given weekdays 0, 1 and 5, when named, then they read "Sunday", "Monday" and "Friday"', () => {
    expect([0, 1, 5].map((day) => weekdayName(day, "en-US"))).toEqual([
      "Sunday",
      "Monday",
      "Friday",
    ]);
  });
});

describe("formatLongDay (B899)", () => {
  it('Given Dec 28, 2026, when shown over a title, then it reads "Monday, December 28"', () => {
    expect(formatLongDay("2026-12-28", "en-US")).toBe("Monday, December 28");
  });
});
