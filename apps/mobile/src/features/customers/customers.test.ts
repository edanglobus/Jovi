// Spec: agent-os/specs/2026-12-15-0157-customer-history (B25, "Phone screens").
// The app has no component test runner, so these test the feature logic the screens call.
import type { CustomerListItem, JobListItem, JobSearchPage } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import {
  cardJobRow,
  cardTimeZone,
  cardTotals,
  customerRow,
  customersEmptyText,
  customersScreenState,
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
  phone: "+15551234567",
  pastJobCount: 4,
  spentCents: 22550,
  lastAddress: "2100 Ross Ave",
  lastJob: { start: "2026-12-11T16:00:00.000Z", jobType: "Lockout" },
  ...parts,
});

const job = (parts: Partial<JobListItem> = {}): JobListItem => ({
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
  ...parts,
});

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
  it('Given a list row, when it is shown, then it reads name (or "No name"), the US-formatted phone, "N jobs", and the spent money formatted from cents', () => {
    const named = customerRow(item());
    const unnamed = customerRow(item({ name: null }));

    expect(named).toEqual({
      title: "Maria Lopez",
      phone: "(555) 123-4567",
      jobs: "4 jobs",
      spent: "$225.50",
    });
    expect(unnamed.title).toBe("No name");
  });
});

describe("cardTotals", () => {
  it('Given searchJobs totals for the customer, when the card shows, then "Total spent" is the done amount and "N jobs" the job count', () => {
    const page = {
      items: [],
      nextCursor: null,
      totals: [
        { businessId: BOB_LOCKS, jobs: 9, amountCents: 99900, unpaidCents: 0 },
        { businessId: KEY_PRO, jobs: 4, amountCents: 22550, unpaidCents: 0 },
      ],
    } as JobSearchPage;

    const totals = cardTotals(page, KEY_PRO);

    expect(totals).toEqual({ label: "Total spent", spent: "$225.50", jobs: "4 jobs" });
  });
});

describe("cardJobRow", () => {
  it("Given a job row of the card, when it is shown, then it reads job type, date in the business time zone, tech name (or none), and the status word", () => {
    const done = cardJobRow(job(), "America/Chicago");
    const open = cardJobRow(
      job({ status: "new", techId: null, techName: null }),
      "America/Chicago",
    );
    const canceled = cardJobRow(job({ status: "canceled" }), "America/Chicago");

    expect(done).toEqual({
      title: "Car lockout",
      subtitle: "#1001 · Dec 14, 2026 · Mike",
      status: "Done",
      dot: { tone: "success" },
    });
    expect(open.subtitle).toBe("#1001 · Dec 14, 2026");
    expect(open.status).toBe("Needs a tech");
    expect(canceled.status).toBe("Canceled");
  });

  // Spec: agent-os/specs/2026-12-23-1331-one-status-word (B481). `dot` is the Badge's look.
  it("Given a customer's open job, when the customer card shows it, then it has the job's own word and dot, never Open", () => {
    const statuses = ["new", "offered", "accepted", "on_the_way", "arrived"] as const;

    const rows = statuses.map((status) => cardJobRow(job({ status }), "America/Chicago"));

    expect(rows.map(({ status, dot }) => [status, dot])).toEqual([
      ["Needs a tech", { tone: "warning" }],
      ["Needs a tech", { tone: "warning" }],
      ["Accepted", { tone: "neutral" }],
      ["On the way", { tone: "info", hollow: true }],
      ["Arrived", { tone: "info" }],
    ]);
  });
});

describe("customersEmptyText", () => {
  it('Given no customers, when the list shows, then the empty state "No customers yet" shows; given a search with no match, then "No customers match" shows', () => {
    expect(customersEmptyText("")).toBe("No customers yet");
    expect(customersEmptyText(undefined)).toBe("No customers yet");
    expect(customersEmptyText("zzz")).toBe("No customers match");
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

    const label = newJobButtonLabel(name);

    expect(label).toBe("New job for Tom");
  });

  it('Given a customer with no name, when the card shows, then the button reads "New job"', () => {
    const noName = null;

    const label = newJobButtonLabel(noName);

    expect(label).toBe("New job");
    expect(newJobButtonLabel("   ")).toBe("New job");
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
  it('Given a customer job 1851 on Dec 17 done by Dani, when the customer card lists it, then the row subtitle is "#1851 · Dec 17, 2026 · Dani" (the card keeps its date format)', () => {
    const done = job({ number: 1851, techName: "Dani", start: "2026-12-17T16:00:00.000Z" });

    const row = cardJobRow(done, "America/Chicago");

    expect(row.subtitle).toBe(`${jobNumber(1851)} · Dec 17, 2026 · Dani`);
  });

  it('Given a customer job 1851 with no tech, when the customer card lists it, then the row subtitle is "#1851 · Dec 17, 2026"', () => {
    const open = job({
      number: 1851,
      status: "new",
      techId: null,
      techName: null,
      start: "2026-12-17T16:00:00.000Z",
    });

    const row = cardJobRow(open, "America/Chicago");

    expect(row.subtitle).toBe(`${jobNumber(1851)} · Dec 17, 2026`);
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
