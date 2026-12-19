// Spec: agent-os/specs/2026-12-19-1100-removed-person-label (B283, Phone job rows): a search row
// keeps the tech id of a person erased in Key Pro; the API answers the name as null.
import type { JobListItem } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { jobRow } from "./search";

const DANI = "0193b6a0-7c00-7000-8000-0000000000a1";

const hiddenCustomerJob: JobListItem = {
  id: "0193b6a0-7c00-7000-8000-000000000101",
  businessId: "0193b6a0-7c00-7000-8000-00000000000a",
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
};

describe("Removed person on phone search rows", () => {
  it('Given a search row of Dani\'s job with the customer hidden, when it is shown, then it names "Removed person"', () => {
    const job = hiddenCustomerJob;

    const row = jobRow(job, "America/Chicago");

    expect(row.subtitle).toBe("Removed person · Dec 10");
  });
});
