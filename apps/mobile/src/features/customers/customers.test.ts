// Spec: agent-os/specs/2026-12-15-0157-customer-history (B25, "Phone screens").
// The app has no component test runner, so these test the feature logic the screens call.
import type { CustomerListItem, JobSearchRow } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import {
  cardJobRow,
  cardTimeZone,
  customerRow,
  customersScreenState,
  listParts,
  newJobButtonLabel,
  searchTerm,
  showCustomersButton,
  showNewJobButton,
} from "./customers";

const KEY_PRO = "0193b6a0-7c00-7000-8000-00000000000a";
const BOB_LOCKS = "0193b6a0-7c00-7000-8000-00000000000b";
const CUSTOMER = "0193b6a0-7c00-7000-8000-0000000000f1";

const item = (parts: Partial<CustomerListItem> = {}): CustomerListItem => ({
  id: CUSTOMER,
  businessId: KEY_PRO,
  name: "Maria Lopez",
  company: null,
  phone: "+15551234567",
  pastJobCount: 4,
  spentCents: 22550,
  lastAddress: "2100 Ross Ave",
  lastJob: { start: "2026-12-11T16:00:00.000Z", jobType: "Lockout" },
  ...parts,
});

const job = (parts: Partial<JobSearchRow> = {}): JobSearchRow => ({
  id: "0193b6a0-7c00-7000-8000-0000000000c1",
  businessId: KEY_PRO,
  number: 1001,
  status: "done",
  urgent: false,
  jobType: { name: "Car lockout", icon: "car" },
  customerId: CUSTOMER,
  customerName: "Maria Lopez",
  address: "2100 Ross Ave",
  techId: "0193b6a0-7c00-7000-8000-0000000000e1",
  techName: "Mike",
  // 9:30 PM on Dec 14 in Chicago, already Dec 15 in UTC.
  start: "2026-12-15T03:30:00.000Z",
  closedAt: null,
  amountCents: 18000,
  paymentMethod: "cash",
  unpaidInvoice: null,
  quotedPriceCents: null,
  notes: null,
  ...parts,
});

const NOW = new Date("2026-12-24T03:00:00.000Z");

describe("showCustomersButton", () => {
  it("Given businesses with customer.view in one business, when the Jobs tab shows, then the Customers button shows; with no customer.view anywhere, it does not", () => {
    const owner = { [KEY_PRO]: ["customer.view", "job.create"], [BOB_LOCKS]: ["job.accept"] };
    const tech = { [KEY_PRO]: ["job.accept", "job.update_status"] };

    expect(showCustomersButton(owner)).toBe(true);
    expect(showCustomersButton(tech)).toBe(false);
    expect(showCustomersButton({})).toBe(false);
  });
});

describe("customerRow", () => {
  // Spec: agent-os/specs/2026-12-24-0400-phone-customers-v4 (B507): phone and spent leave the row.
  it('Given a list row, when it is shown, then it reads the name (or the phone), and "N jobs"', () => {
    const named = customerRow(item(), "America/Chicago", NOW);
    const unnamed = customerRow(item({ name: null }), "America/Chicago", NOW);

    expect(named).toEqual({ title: "Maria Lopez", line: "Lockout, Dec 11", end: "4 jobs" });
    expect(unnamed.title).toBe("555-123-4567");
  });
});

describe("cardJobRow", () => {
  it("Given a job row of the card, when it is shown, then it reads job type, date in the business time zone, tech name (or none), and the status word", () => {
    const done = cardJobRow(job(), "America/Chicago", NOW);
    const open = cardJobRow(
      job({ status: "new", techId: null, techName: null }),
      "America/Chicago",
      NOW,
    );
    const canceled = cardJobRow(job({ status: "canceled" }), "America/Chicago", NOW);

    expect(done).toMatchObject({ title: "Car lockout · #1001", line: "Dec 14, Mike" });
    expect(open.line).toBe("Dec 14, Needs a tech");
    expect(canceled.line).toBe("Dec 14, Mike, Canceled");
    // An imported job: the file's tech, who is no member here.
    expect(
      cardJobRow(job({ techId: null, techName: "Old Sam" }), "America/Chicago", NOW).line,
    ).toBe("Dec 14, Old Sam");
  });

  // Spec: agent-os/specs/2026-12-29-1700-close-not-paid (B933)
  it("Given a job closed as not paid, then it says what is owed in place of what was paid", () => {
    const notPaid = { amountCents: 16_000, taxBasisPoints: null, taxCents: 0, totalCents: 16_000 };
    const row = cardJobRow(job({ amountCents: null, notPaid }), "America/Chicago", NOW);

    expect(row).toMatchObject({ line: "Dec 14, Mike", amount: "$160 not paid" });
  });

  it("Given a job done before its planned day, then its line says both days (B627)", () => {
    const row = cardJobRow(
      job({ status: "done", plannedStart: "2026-12-17T21:00:00.000Z" }),
      "America/Chicago",
      NOW,
    );

    expect(row.line).toBe("Dec 14, Mike, Originally Dec 17");
  });

  // Spec: agent-os/specs/2026-12-23-1331-one-status-word (B481). `dot` is the Badge's look.
  it("Given a customer's open job, when the customer card shows it, then it has the job's own word and dot, never Open", () => {
    const statuses = ["new", "offered", "accepted", "on_the_way", "arrived"] as const;

    const rows = statuses.map((status) => cardJobRow(job({ status }), "America/Chicago", NOW));

    expect(rows.map((row) => row.line)).toEqual([
      "Dec 14, Mike, Needs a tech",
      "Dec 14, Mike, Needs a tech",
      "Dec 14, Mike, Accepted",
      "Dec 14, Mike, On the way",
      "Dec 14, Mike, Arrived",
    ]);
  });
});

describe("customersScreenState", () => {
  it("Given the list or card fails to load, when it shows, then an error with Try again shows, and loading shows while it loads", () => {
    const loading = customersScreenState({ isPending: true, hasData: false, errorCode: null });
    const failed = customersScreenState({
      isPending: false,
      hasData: false,
      errorCode: "internal_error",
    });
    const ready = customersScreenState({ isPending: false, hasData: true, errorCode: null });

    expect(loading).toBe("loading");
    expect(failed).toBe("failed");
    expect(ready).toBe("ready");
  });
});

// Spec: agent-os/specs/2026-12-15-0715-new-job-prefill (B84, "Customer card button", "Permissions").
describe("newJobButtonLabel", () => {
  it('Given the customer "Tom Becker", when the card shows, then the button reads "New job for Tom"', () => {
    const name = "Tom Becker";

    const label = newJobButtonLabel({ name, company: "Becker LLC" });

    expect(label).toBe("New job for Tom");
  });

  it('Given a customer with no name, when the card shows, then the button reads "New job"', () => {
    const noName = null;

    const label = newJobButtonLabel({ name: noName, company: null });

    expect(label).toBe("New job");
    expect(newJobButtonLabel({ name: "   ", company: null })).toBe("New job");
    expect(newJobButtonLabel({ name: null, company: "Becker LLC" })).toBe("New job for Becker LLC");
  });
});

describe("showNewJobButton", () => {
  it("Given a person with `customer.view` but without `job.create` in the card's business, when the card shows, then there is no New job button", () => {
    const businesses = {
      [KEY_PRO]: ["customer.view"],
      [BOB_LOCKS]: ["customer.view", "job.create"],
    };

    const shown = showNewJobButton(businesses, KEY_PRO);

    expect(shown).toBe(false);
    expect(showNewJobButton(businesses, BOB_LOCKS)).toBe(true);
    expect(showNewJobButton({}, KEY_PRO)).toBe(false);
  });
});

// Spec: agent-os/specs/2026-12-15-1150-business-time-zone (B164, "Phone (customer card)").
// use-customer.ts reads getBusinessTimeZone for every member and passes its answer here.
describe("cardTimeZone", () => {
  it("given a tech opens a customer card, when job dates show, then they use the business time zone from the new route, not the phone's", () => {
    const businessZone = "America/Denver";
    const phoneZone = "Asia/Tokyo";

    const zone = cardTimeZone(businessZone, phoneZone);

    expect(zone).toBe("America/Denver");
  });

  it("given the time zone has not loaded or failed, when job dates show, then they use the phone's zone, else UTC", () => {
    const phoneZone = "Asia/Tokyo";

    const whileLoading = cardTimeZone(undefined, phoneZone);
    const noPhoneZone = cardTimeZone(undefined, undefined);

    expect(whileLoading).toBe("Asia/Tokyo");
    expect(noPhoneZone).toBe("UTC");
  });
});

// Spec: agent-os/specs/2026-12-15-1710-job-number-screens (Phone: customer card).
/** "#1851", built the same way in every job number test. */
const jobNumber = (n: number) => `#${n}`;

describe("cardJobRow job number", () => {
  it('Given a customer job 1851 on Dec 17 done by Dani, when the customer card lists it, then the row title is "Car lockout · #1851" and the line "Dec 17, Dani"', () => {
    const done = job({ number: 1851, techName: "Dani", start: "2026-12-17T16:00:00.000Z" });

    const row = cardJobRow(done, "America/Chicago", NOW);

    expect(row.title).toBe(`Car lockout · ${jobNumber(1851)}`);
    expect(row.line).toBe("Dec 17, Dani");
  });

  it('Given a customer job 1851 with no tech, when the customer card lists it, then the row line is "Dec 17, Needs a tech"', () => {
    const open = job({
      number: 1851,
      status: "new",
      techId: null,
      techName: null,
      start: "2026-12-17T16:00:00.000Z",
    });

    const row = cardJobRow(open, "America/Chicago", NOW);

    expect(row.line).toBe("Dec 17, Needs a tech");
  });
});

// Spec: agent-os/specs/2026-12-23-2045-job-text-and-lock-guard (B552)
describe("the text of a customer search", () => {
  it("Given a search text with a tab or half an emoji inside, when the app builds the body, then it is one clean line; given a search with fewer than 2 characters left, when it is typed, then it asks without `q`", () => {
    const typed = ["Maria\tLopez", "Maria \ud83d", "\u0000\u0007\u009f", "M\u0000"];

    const sent = typed.map(searchTerm);

    expect(sent).toEqual(["Maria Lopez", "Maria", undefined, undefined]);
  });
});

// Spec: agent-os/specs/2026-12-27-2300-people-and-my-time
describe("listParts", () => {
  const zones = { [KEY_PRO]: "America/Chicago" };
  const on = (start: string | null) =>
    item({ lastJob: start === null ? null : { start, jobType: "Lockout" } });
  // 9 PM on Dec 23 in Chicago.
  const tomorrow = on("2026-12-24T16:00:00.000Z");
  const earlierToday = on("2026-12-23T14:00:00.000Z");
  const yesterday = on("2026-12-22T16:00:00.000Z");

  it('Given jobs tomorrow, earlier today and yesterday, then the first two are one card "Today and coming up" and the third its own card "Lately"', () => {
    expect(listParts([tomorrow, earlierToday, yesterday], zones, NOW)).toEqual([
      { title: "Today and coming up", isFirst: true, isLast: false },
      { isFirst: false, isLast: true },
      { title: "Lately", isFirst: true, isLast: true },
    ]);
  });

  it('Given only old jobs, or a time zone that is not read yet, then all of it is one card "Lately"', () => {
    const one = [
      { title: "Lately", isFirst: true, isLast: false },
      { isFirst: false, isLast: true },
    ];

    expect(listParts([yesterday, yesterday], zones, NOW)).toEqual(one);
    expect(listParts([tomorrow, yesterday], {}, NOW)).toEqual(one);
  });

  it("Given a customer with no job among the coming ones, then the first card isn't cut there", () => {
    const titles = listParts([tomorrow, on(null), earlierToday, yesterday], zones, NOW).map(
      (part) => part.title,
    );

    expect(titles).toEqual(["Today and coming up", undefined, undefined, "Lately"]);
  });

  it("Given customers with no job, then they are among the coming ones only when one of those follows", () => {
    const titles = (items: CustomerListItem[]) =>
      listParts(items, zones, NOW).map((part) => part.title);

    expect(titles([tomorrow, on(null), yesterday])).toEqual([
      "Today and coming up",
      "Lately",
      undefined,
    ]);
    expect(titles([on(null), yesterday])).toEqual(["Lately", undefined]);
    expect(titles([on(null), on(null)])).toEqual(["Lately", undefined]);
  });

  it("Given no customers, then there are no parts", () => {
    expect(listParts([], zones, NOW)).toEqual([]);
  });
});
