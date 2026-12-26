// Spec: agent-os/specs/2026-12-26-1745-app-speed, "Dates and money in lists"
import { afterEach, describe, expect, it, vi } from "vitest";
import { businessClock } from "../calendar";
import { type Cents, formatMoney } from "../money";
import { formatDate, formatDay } from "./date";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("kept formats", () => {
  it("Given a list of 100 jobs in one zone, when each row says its day, time and clock, then each format is made at most once", () => {
    const made = vi.spyOn(Intl, "DateTimeFormat");
    const zone = { locale: "en-US", timeZone: "America/Denver" };

    for (let minute = 0; minute < 100; minute += 1) {
      const at = new Date(Date.UTC(2026, 11, 26, 12, minute));
      formatDate(at, { ...zone, show: "time" });
      formatDate(at, { ...zone, show: "monthDay" });
      businessClock(at, zone.timeZone);
      formatDay("2026-12-26", zone.locale);
    }

    expect(made.mock.calls.length).toBeLessThanOrEqual(4);
  });

  it("Given a list of 100 prices, when each is said, then the money format is made at most once", () => {
    const made = vi.spyOn(Intl, "NumberFormat");

    for (let cents = 0; cents < 100; cents += 1) formatMoney(cents as Cents, "en-US", "CAD");

    expect(made.mock.calls.length).toBeLessThanOrEqual(1);
  });

  it("Given the same moment in two zones, when it is said in one and then the other, then each says its own time", () => {
    const at = "2026-12-14T03:00:00.000Z";
    const day = (timeZone: string) => formatDate(at, { locale: "en-US", timeZone, show: "date" });

    expect([day("UTC"), day("America/New_York"), day("UTC")]).toEqual([
      "Dec 14, 2026",
      "Dec 13, 2026",
      "Dec 14, 2026",
    ]);
  });

  it("Given whole dollars, when they are said without cents and then with, then each keeps its own form", () => {
    const whole = 18_000 as Cents;

    expect(formatMoney(whole, "en-US", "USD", { trimZeroCents: true })).toBe("$180");
    expect(formatMoney(whole)).toBe("$180.00");
  });

  it("Given a time zone nobody knows, when it is asked twice, then it throws both times", () => {
    const ask = () => formatDate(new Date(0), { locale: "en-US", timeZone: "Mars/Base" });

    expect(ask).toThrow(RangeError);
    expect(ask).toThrow(RangeError);
  });
});
