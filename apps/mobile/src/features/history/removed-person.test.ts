// Spec: agent-os/specs/2026-12-19-1100-removed-person-label (B283, Phone job rows): a done job
// keeps the tech id of a person erased in Key Pro; the API answers the name as null.
import type { JobListItem } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { historyRow } from "./history";

const DANI = "0193b6a0-7c00-7000-8000-0000000000a1";
const ZONE = "America/Chicago";

const doneJob = (parts: Partial<JobListItem> = {}): JobListItem => ({
  id: "0193b6a0-7c00-7000-8000-000000000101",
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
  start: "2026-11-14T18:00:00.000Z",
  closedAt: "2026-11-14T19:00:00.000Z",
  amountCents: 18000,
  paymentMethod: "cash",
  unpaidInvoice: null,
  ...parts,
});

describe("Removed person in phone History", () => {
  it('Given a done job of Dani in History, when the row is shown, then its subtitle has "Removed person" where the tech name goes', () => {
    const danisJob = doneJob();

    const row = historyRow(danisJob, ZONE);

    expect(row.subtitle).toBe("Maria Lopez · Removed person · Nov 14");
    expect(row.amount).toBe("$180");
  });

  it("Given a job with no tech id in History, when the row is shown, then the subtitle still leaves the tech out", () => {
    const noTech = doneJob({ techId: null, techName: null });

    const row = historyRow(noTech, ZONE);

    expect(row.subtitle).toBe("Maria Lopez · Nov 14");
  });
});
