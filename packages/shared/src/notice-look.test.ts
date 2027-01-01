// Spec: agent-os/specs/2026-12-28-1400-servlex-look (B916).
import { describe, expect, it } from "vitest";
import type { JobsTableRow } from "./contract/jobs";
import type { ClientListedNotification } from "./contract/messaging";
import {
  businessesToAsk,
  jobsWithoutTech,
  noTechAsk,
  noticeGroups,
  noticeGroupTexts,
  noticeMark,
} from "./notice-look";

const NOW = new Date(2026, 11, 29, 14, 0);
const notice = (id: string, at: Date, category = "job_taken", jobId: string | null = null) =>
  ({
    id,
    category,
    jobId,
    businessId: "b1",
    createdAt: at.toISOString(),
  }) as ClientListedNotification;
const told = (notices: ClientListedNotification[], withoutTech: string[] = []) =>
  noticeGroups(notices, NOW, withoutTech).map(({ key, items }) => [
    noticeGroupTexts[`notifications.${key}`],
    ...items.map(({ id }) => id),
  ]);

describe("Notices by what they need, then by day", () => {
  it("Given notices of several days, then each is under its own day, newest first, and a day with none isn't there", () => {
    const notices = [
      notice("5 min", new Date(2026, 11, 29, 13, 55)),
      notice("midnight", new Date(2026, 11, 29, 0, 0)),
      notice("last night", new Date(2026, 11, 28, 23, 59)),
      notice("Sunday", new Date(2026, 11, 27, 23, 59)),
    ];

    expect(told(notices)).toEqual([
      ["Today", "5 min", "midnight"],
      ["Yesterday", "last night"],
      ["Earlier", "Sunday"],
    ]);
    expect(told(notices.slice(3))).toEqual([["Earlier", "Sunday"]]);
  });

  it("Given jobs nobody took, then only those that still have no tech are on top, each once; log ins are at the end", () => {
    const at = (minute: number) => new Date(2026, 11, 29, 13, minute);
    const notices = [
      notice("login", at(50), "new_device_login"),
      notice("back", at(40), "job_handed_back", "j1"),
      notice("taken since", at(30), "job_not_taken", "j2"),
      notice("same job before", at(20), "job_not_taken", "j1"),
      notice("done", at(10), "job_closed", "j1"),
    ];

    expect(told(notices, ["j1"])).toEqual([
      ["Needs you", "back"],
      ["Today", "taken since", "same job before", "done"],
      ["Your account", "login"],
    ]);
  });
});

describe("Whose jobs to ask about", () => {
  const back = notice("back", NOW, "job_handed_back", "j1");

  it("Given a notice of a job with no tech, then its business once, only for who may give its jobs", () => {
    expect(businessesToAsk([back, back], { b1: ["job.view_all", "job.assign"] })).toEqual(["b1"]);
    expect(businessesToAsk([back], { b1: ["job.view_all"] })).toEqual([]);
    expect(businessesToAsk([back], {})).toEqual([]);
    expect(
      businessesToAsk([notice("one", NOW, "job_closed")], { b1: ["job.view_all", "job.assign"] }),
    ).toEqual([]);
  });

  it("Given the jobs that need the owner, then only new ones have no tech; an offered one waits for its tech", () => {
    const items = ["new", "offered", "on_the_way"].map((status) => ({ id: status, status }));

    expect(jobsWithoutTech({ items: items as unknown as JobsTableRow[] })).toEqual(["new"]);
    expect(noTechAsk("b1")).toMatchObject({ businessId: "b1", needsYou: true });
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
