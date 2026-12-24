// Spec: agent-os/specs/2026-12-23-1646-phone-jobs-v4 (B505), "The list" and "Shared parts": the page
// and group rules of the Jobs table, one copy for the web and the phone.
// Assumed door: onePage(pages), jobsGroupKind(day, today, afterNeedsYou), jobsDayText(day, today).
import { describe, expect, it } from "vitest";
import {
  type JobsTablePage,
  type JobsTableRow,
  jobsDayText,
  jobsGroupKind,
  onePage,
} from "./index";

const TODAY = "2026-12-23";

const row = (id: string, parts: Partial<JobsTableRow> = {}): JobsTableRow => ({
  id,
  businessId: "0193b6a0-7c00-7000-8000-00000000000a",
  number: 1042,
  status: "accepted",
  urgent: false,
  jobType: { name: "Rekey", icon: "key" },
  customerId: "0193b6a0-7c00-7000-8000-0000000000d1",
  customerName: null,
  address: null,
  techId: null,
  techName: null,
  start: "2026-12-23T23:15:00.000Z",
  closedAt: null,
  amountCents: null,
  paymentMethod: null,
  unpaidInvoice: null,
  day: TODAY,
  quotedPriceCents: null,
  needsYou: null,
  lateSince: null,
  techPhone: null,
  ...parts,
});

const page = (parts: Partial<JobsTablePage>): JobsTablePage => ({
  items: [],
  nextCursor: null,
  timeZone: "America/Chicago",
  today: TODAY,
  groups: [],
  totals: { jobs: 0, totalCents: 0, paidCents: 0, unpaidCents: 0, stillToDoCents: 0 },
  needsYouJobs: 0,
  allJobs: 0,
  ...parts,
});

describe("the pages read so far as one", () => {
  it("Given a group that runs over two pages, when the next page is read, then it is still one group and no job shows twice, with the newest page's counts", () => {
    const first = page({
      items: [row("a"), row("b")],
      nextCursor: "next",
      groups: [{ day: TODAY, jobs: 3, totalCents: 0 }],
      needsYouJobs: 1,
    });
    const second = page({
      items: [row("b"), row("c")],
      groups: [{ day: TODAY, jobs: 4, totalCents: 0 }],
      needsYouJobs: 2,
    });

    const read = onePage([first, second]);

    expect(read?.items.map((item) => item.id)).toEqual(["a", "b", "c"]);
    expect(read?.groups).toEqual([{ day: TODAY, jobs: 4, totalCents: 0 }]);
    expect(read).toMatchObject({ needsYouJobs: 2, nextCursor: null });
  });

  it("Given no page read yet, then there is nothing", () => {
    const read = onePage([]);

    expect(read).toBeUndefined();
  });
});

describe("what a group is", () => {
  it.each([
    [null, false, "needs_you"],
    [TODAY, true, "rest_of_today"],
    [TODAY, false, "today"],
    ["2026-12-24", true, "tomorrow"],
    ["2026-12-22", true, "yesterday"],
    ["2026-12-26", true, "other_day"],
    ["2026-12-20", false, "other_day"],
  ] as const)(
    "Given the day %s after Needs you %s, then the group is %s",
    (day, afterNeedsYou, kind) => {
      const found = jobsGroupKind(day, TODAY, afterNeedsYou);

      expect(found).toBe(kind);
    },
  );

  it("Given another day, then its text is the weekday and date, with the year when it is not this one", () => {
    const thisYear = jobsDayText("2026-12-26", TODAY);
    const nextYear = jobsDayText("2027-01-01", TODAY);

    expect(thisYear).toBe("Sat, Dec 26");
    expect(nextYear).toBe("Fri, Jan 1, 2027");
  });
});
