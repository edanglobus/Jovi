import { describe, expect, it } from "vitest";
import { formatDate } from "./date";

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

  it("given a time zone that does not exist, when formatted, then it throws", () => {
    expect(() => formatDate(at, { locale: "en-US", timeZone: "Mars/Base" })).toThrow();
  });
});
