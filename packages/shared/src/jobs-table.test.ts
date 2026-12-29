// Spec: agent-os/specs/2026-12-23-1646-phone-jobs-v4 (B505), "The list" and "Shared parts": the page
// and group rules of the Jobs table, one copy for the web and the phone.
// Assumed door: onePage(pages), jobsGroupKind(day, today, afterNeedsYou), jobsDayText(day, today).
import { describe, expect, it } from "vitest";
import {
  type JobsTablePage,
  type JobsTableRow,
  jobsDayText,
  jobsGroupKind,
  jobsGroupViews,
  onePage,
  rowCents,
  shortAddress,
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

// Spec: agent-os/specs/2026-12-27-1930-calendar-and-jobs
describe("today in its parts", () => {
  const group = (jobs: number) => ({ day: TODAY, jobs, totalCents: 99 });

  it("Given all of today is read, then it is cut into now, to do and done, each with its own count and money", () => {
    const items = [
      row("paid", { status: "done", amountCents: 10_000, taxCents: 825 }),
      row("off", { status: "canceled", quotedPriceCents: 5000 }),
      row("next", { quotedPriceCents: 13_000 }),
      row("here", { status: "arrived", quotedPriceCents: null }),
      row("needs", { needsYou: "no_tech", quotedPriceCents: 7000 }),
    ];
    const views = jobsGroupViews(
      page({ items, groups: [{ day: null, jobs: 1, totalCents: 7000 }, group(4)] }),
    );

    expect(views.map(({ part, jobs, totalCents }) => [part, jobs, totalCents])).toEqual([
      [null, 1, 7000],
      ["now", 1, 0],
      ["to_do", 1, 13_000],
      ["done", 2, 10_825],
    ]);
  });

  it("Given not all of today is read, then it stays one group with the API's numbers", () => {
    const views = jobsGroupViews(page({ items: [row("a")], groups: [group(3)] }));

    expect(views).toMatchObject([{ part: null, jobs: 3, totalCents: 99 }]);
  });

  it("Given a job that is still owed, or lists its waiting estimate, then that is its money", () => {
    const unpaidInvoice = { id: "i", number: 7, totalCents: 9500 } as JobsTableRow["unpaidInvoice"];

    expect(rowCents(row("a", { quotedPriceCents: 100, unpaidInvoice }))).toBe(9500);
    expect(rowCents(row("b", { quotedPriceCents: 100, waitingEstimateCents: 300 }))).toBe(300);
    const notPaid = { amountCents: 20000, taxBasisPoints: 825, taxCents: 1650, totalCents: 21650 };
    const closed = { status: "done", quotedPriceCents: 100 } as const;
    expect(rowCents(row("c", { ...closed, notPaid }))).toBe(21650);
    // Its sent invoice says what is owed, and it is counted once.
    expect(rowCents(row("d", { ...closed, notPaid, unpaidInvoice }))).toBe(9500);
    const noPrice = { amountCents: null, taxBasisPoints: 825, taxCents: null, totalCents: null };
    expect(rowCents(row("e", { ...closed, notPaid: noPrice }))).toBe(0);
  });
});

describe("shortAddress", () => {
  it("Given an address, then the state and zip at its end are left out, and any other address stays whole", () => {
    expect(shortAddress("14 Park Row, Springfield, NJ 07081")).toBe("14 Park Row, Springfield");
    expect(shortAddress("14 Park Row, Springfield, NJ")).toBe("14 Park Row, Springfield");
    expect(shortAddress("2100 Ross Ave")).toBe("2100 Ross Ave");
    expect(shortAddress("Herzl 5, Haifa, Israel")).toBe("Herzl 5, Haifa, Israel");
    expect(shortAddress("")).toBe("");
  });
});
