import { describe, expect, it } from "vitest";
import { formatDate, formatTime } from "./date";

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
