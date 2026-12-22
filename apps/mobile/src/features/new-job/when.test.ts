// Spec: agent-os/specs/2026-12-14-2355-schedule-time (New job form: When)
import { describe, expect, it } from "vitest";
import { emptyDraft } from "./form";
import { canOpenPicker, chooseNow, pickerStart, scheduledAtFromPick, whenRowText } from "./when";

const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";

describe("business time picks", () => {
  it("Given the business is in America/Los_Angeles and the phone in America/New_York, when the owner picks Dec 15, 9:00 AM, then scheduledAt is 2026-12-15T17:00:00.000Z", () => {
    // The picker's Date only carries wall-clock fields; they are the business's wall time.
    const picked = new Date(2026, 11, 15, 9, 0);

    expect(scheduledAtFromPick(picked, "America/Los_Angeles")).toBe("2026-12-15T17:00:00.000Z");
  });

  it("Given the business is in America/Los_Angeles and the phone in America/New_York, when the row shows the pick, then it has the time with the business zone's short name", () => {
    const text = whenRowText("2026-12-15T17:00:00.000Z", {
      businessTimeZone: "America/Los_Angeles",
      deviceTimeZone: "America/New_York",
    });

    expect(text).toContain("9:00");
    expect(text).toContain("PST");
  });

  it('Given a zone with no short name ("GMT+2"), when the picked time is shown, then the whole name shows', () => {
    const text = whenRowText("2026-12-15T17:00:00.000Z", {
      businessTimeZone: "Asia/Jerusalem",
      deviceTimeZone: "America/New_York",
    });

    expect(text).toMatch(/7:00.* GMT\+2$/);
  });

  it("Given the phone is in the business zone, when the row shows the pick, then no zone name is added", () => {
    const text = whenRowText("2026-12-15T17:00:00.000Z", {
      businessTimeZone: "America/New_York",
      deviceTimeZone: "America/New_York",
    });

    expect(text).toContain("12:00");
    expect(text).not.toContain("EST");
  });
  it("Given the business zone failed and a time is in the draft, when the row shows it, then it is the phone's time with its zone name, so nothing hidden is sent", () => {
    const text = whenRowText("2026-12-15T17:00:00.000Z", {
      businessTimeZone: undefined,
      deviceTimeZone: "America/New_York",
    });

    expect(text).toContain("12:00");
    expect(text).toContain("EST");
  });
});

describe("pickerStart", () => {
  it("Given the picker opens with nothing picked, when it shows, then it starts at the business's now rounded up to the next 15 minutes", () => {
    // 2026-12-15T14:07Z is 09:07 in New York.
    const start = pickerStart(new Date("2026-12-15T14:07:00.000Z"), "America/New_York", null);

    expect(start).toEqual({ day: "2026-12-15", minute: 9 * 60 + 15 });
  });

  it("Given it is 23:50 in the business, when the picker opens, then it starts at 00:00 the next day", () => {
    // 2026-12-16T04:50Z is 23:50 on Dec 15 in New York.
    const start = pickerStart(new Date("2026-12-16T04:50:00.000Z"), "America/New_York", null);

    expect(start).toEqual({ day: "2026-12-16", minute: 0 });
  });

  it("Given a time is already picked, when the picker opens, then it starts at that time in the business zone", () => {
    const start = pickerStart(
      new Date("2026-12-15T14:07:00.000Z"),
      "America/Los_Angeles",
      "2026-12-20T17:30:00.000Z",
    );

    expect(start).toEqual({ day: "2026-12-20", minute: 9 * 60 + 30 });
  });
});

describe("draft When", () => {
  it("Given a picked time, when the owner switches back to Now, then scheduledAt is cleared", () => {
    const draft = {
      ...emptyDraft(JOB),
      when: "scheduled" as const,
      scheduledAt: "2026-12-15T17:00:00.000Z",
    };

    expect(chooseNow(draft)).toMatchObject({ when: "now", scheduledAt: null });
  });
});

describe("canOpenPicker", () => {
  it("Given the business time zone is loading or failed to load, when the owner taps Pick date & time, then the picker does not open", () => {
    expect(canOpenPicker(undefined)).toBe(false);
  });

  it("Given the business time zone loaded, when the owner taps Pick date & time, then the picker opens", () => {
    expect(canOpenPicker("America/New_York")).toBe(true);
  });
});
