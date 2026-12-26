// Spec: agent-os/specs/2026-12-19-1100-removed-person-label (B283, Phone job rows): a customer's
// job keeps the tech id of a person erased in Key Pro; the API answers the name as null.
import type { JobSearchRow } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { cardJobRow } from "./customers";

const DANI = "0193b6a0-7c00-7000-8000-0000000000a1";

const danisJob: JobSearchRow = {
  id: "0193b6a0-7c00-7000-8000-0000000000c1",
  businessId: "0193b6a0-7c00-7000-8000-00000000000a",
  number: 1001,
  status: "done",
  urgent: false,
  jobType: { name: "Car lockout", icon: "car" },
  customerId: "0193b6a0-7c00-7000-8000-0000000000d1",
  customerName: "Maria Lopez",
  address: "2100 Ross Ave",
  techId: DANI,
  techName: null,
  start: "2026-12-14T18:00:00.000Z",
  closedAt: null,
  amountCents: 18000,
  paymentMethod: "cash",
  unpaidInvoice: null,
  quotedPriceCents: null,
  notes: null,
};

describe("Removed person on the phone customer card", () => {
  it('Given a customer\'s job of Dani, when Olivia opens the customer card, then the job line names "Removed person"', () => {
    const job = danisJob;

    const row = cardJobRow(job, "America/Chicago", new Date("2026-12-24T03:00:00.000Z"));

    expect(row.line).toBe("Dec 14, Removed person, Done");
  });
});
