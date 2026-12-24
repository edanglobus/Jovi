// Spec: agent-os/specs/2026-12-19-1100-removed-person-label (B283, Phone job rows): a search row
// keeps the tech id of a person erased in Key Pro; the API answers the name as null.
import type { BusinessActions, JobsTablePage, JobsTableRow } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { jobGroups } from "./jobs-tab";

const DANI = "0193b6a0-7c00-7000-8000-0000000000a1";

const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";

const hiddenCustomerJob: JobsTableRow = {
  id: "0193b6a0-7c00-7000-8000-000000000101",
  businessId: BUSINESS,
  number: 1042,
  status: "done",
  urgent: false,
  jobType: { name: "Car lockout", icon: "car" },
  customerId: "0193b6a0-7c00-7000-8000-0000000000d1",
  customerName: null,
  address: null,
  techId: DANI,
  techName: null,
  start: "2026-12-10T18:00:00.000Z",
  closedAt: "2026-12-10T19:00:00.000Z",
  amountCents: 18000,
  paymentMethod: "cash",
  unpaidInvoice: null,
  day: "2026-12-10",
  quotedPriceCents: null,
  needsYou: null,
  lateSince: null,
  techPhone: null,
};

describe("Removed person on phone search rows", () => {
  it('Given a search row of Dani\'s job with the customer hidden, when it is shown, then it names "Removed person"', () => {
    const page: JobsTablePage = {
      items: [hiddenCustomerJob],
      nextCursor: null,
      timeZone: "America/Chicago",
      today: "2026-12-10",
      groups: [{ day: "2026-12-10", jobs: 1, totalCents: 18000 }],
      totals: { jobs: 1, totalCents: 18000, paidCents: 18000, unpaidCents: 0, stillToDoCents: 0 },
      needsYouJobs: 0,
      allJobs: 1,
    };

    // The owner's row names the tech; a tech's own list has only their jobs, so no tech name (B505).
    const [group] = jobGroups(page, {
      now: new Date("2026-12-10T20:00:00.000Z"),
      businessId: BUSINESS,
      businesses: { [BUSINESS]: ["job.view_all"] } as BusinessActions,
      me: {
        userId: DANI,
        jobRoute: () => {
          throw new Error("not opened here");
        },
      },
    });

    expect(group?.rows[0]?.line).toBe("12:00 PM, Removed person, Done");
  });
});
