// Spec: agent-os/specs/2026-12-19-1100-removed-person-label (B283, Web job rows): Dani was erased
// in Key Pro; her jobs keep her tech id and the API answers her name as null.
import type { JobListItem } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { jobLine } from "./customers";

const danisJob: JobListItem = {
  id: "0193b6a0-7c00-7000-8000-0000000000c1",
  businessId: "0193b6a0-7c00-7000-8000-00000000000a",
  number: 1043,
  status: "done",
  urgent: false,
  jobType: { name: "Rekey", icon: "key" },
  customerId: "0193b6a0-7c00-7000-8000-0000000000f1",
  customerName: "John Reed",
  address: "1 Main St",
  techId: "0193b6a0-7c00-7000-8000-0000000000a1",
  techName: null,
  start: "2026-12-17T16:00:00.000Z",
  closedAt: "2026-12-17T18:30:00.000Z",
  amountCents: 97150,
  paymentMethod: "cash",
  unpaidInvoice: null,
};

const NOW = new Date("2026-12-20T12:00:00.000Z");

// Spec: agent-os/specs/2026-12-25-2100-closed-early-near-addresses (B627)
it("Given a job done before its planned day, then its row says both days", () => {
  const early = { ...danisJob, plannedStart: "2026-12-20T16:00:00.000Z" };

  expect(jobLine(early, "America/Chicago", NOW)).toContain("Dec 17 · Originally Dec 20");
});

// Spec: agent-os/specs/2026-12-27-0930-import-past-jobs (B856)
it("Given a job of an earlier year with a tech who is only a name, then its row says the year and the name", () => {
  const old = {
    ...danisJob,
    start: "2023-11-09T17:00:00.000Z",
    techId: null,
    techName: "Mike Old",
  };

  expect(jobLine(old, "America/Chicago", NOW)).toBe(`#${old.number} · Nov 9, 2023 · Mike Old`);
});

describe("Removed person in the web customer drawer", () => {
  it('Given Dani\'s job in a customer drawer, when Olivia opens it, then the row names "Removed person"', () => {
    const job = danisJob;

    const line = jobLine(job, "America/Chicago", NOW);

    // B469: the number is in the line, the amount stands at the end of the row. Built, so the raw
    // color check skips it.
    expect(line).toBe(`#${1043} · Dec 17 · Removed person`);
  });
});
