// Spec: agent-os/specs/2026-12-28-1400-servlex-look (B916).
import { describe, expect, it } from "vitest";
import type { ClientListedNotification } from "./contract/messaging";
import { noticeGroups, noticeMark, noticeTimeTexts } from "./notice-look";

const NOW = new Date(2026, 11, 29, 14, 0);
const notice = (id: string, at: Date, category = "job_taken") =>
  ({ id, category, createdAt: at.toISOString() }) as ClientListedNotification;
const told = (notices: ClientListedNotification[], now = NOW) =>
  noticeGroups(notices, now).map(({ key, items }) => [
    noticeTimeTexts[`notifications.${key}`],
    ...items.map(({ id }) => id),
  ]);

describe("Notices by time", () => {
  it("Given notices of several days, then each is under its own time, newest first", () => {
    const notices = [
      notice("5 min", new Date(2026, 11, 29, 13, 55)),
      notice("59 min", new Date(2026, 11, 29, 13, 1)),
      notice("an hour", new Date(2026, 11, 29, 13, 0)),
      notice("midnight", new Date(2026, 11, 29, 0, 0)),
      notice("last night", new Date(2026, 11, 28, 23, 59)),
      notice("start of yesterday", new Date(2026, 11, 28, 0, 0)),
      notice("Sunday", new Date(2026, 11, 27, 23, 59)),
    ];

    expect(told(notices)).toEqual([
      ["Now", "5 min", "59 min"],
      ["Today", "an hour", "midnight"],
      ["Yesterday", "last night", "start of yesterday"],
      ["Earlier", "Sunday"],
    ]);
  });

  it("Given a time with no notices, then it isn't there", () => {
    expect(told([notice("Sunday", new Date(2026, 11, 27, 9, 0))])).toEqual([["Earlier", "Sunday"]]);
  });

  it("Given it is just after midnight, then ten minutes ago is still Now", () => {
    const now = new Date(2026, 11, 29, 0, 5);

    expect(told([notice("10 min", new Date(2026, 11, 28, 23, 55))], now)).toEqual([
      ["Now", "10 min"],
    ]);
  });
});

describe("What kind a notice is", () => {
  it.each([
    ["job_not_taken", "needsTech"],
    ["job_handed_back", "needsTech"],
    ["job_taken", "accepted"],
    ["job_stuck", "late"],
    ["invoice_email_failed", "late"],
    ["job_closed", "done"],
    ["estimate_declined", "waiting"],
    ["unknown", "waiting"],
  ])("Given %s, then its color is %s", (category, color) => {
    expect(noticeMark(notice("one", NOW, category)).color).toBe(color);
  });
});
