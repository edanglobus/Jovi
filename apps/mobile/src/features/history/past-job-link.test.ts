// Spec: agent-os/specs/2026-12-21-0631-close-photo-view (B314), "Phone: Past job (owner)".
// Month detail opens Past job for a done row when the person has `job.view_all` there (display
// only; the API checks). Assumed door: historyRowRoute(item, businesses) in history.ts answers
// pastJobRoute(jobId, businessId) from features/past-job, or null when nothing opens.
import type { BusinessActions, JobListItem } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { pastJobRoute } from "../past-job";
import { historyRowRoute } from "./history";

const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const JOB = "0193b6a0-7c00-7000-8000-000000000101";

const item = (parts: Partial<JobListItem> = {}): JobListItem => ({
  id: JOB,
  businessId: BUSINESS,
  number: 1042,
  status: "done",
  urgent: false,
  jobType: { name: "AC service call", icon: "fan" },
  customerId: "0193b6a0-7c00-7000-8000-0000000000d1",
  customerName: "Maria Lopez",
  address: "2100 Ross Ave",
  techId: "0193b6a0-7c00-7000-8000-0000000000a1",
  techName: "Dani",
  start: "2026-11-30T19:00:00.000Z",
  closedAt: "2026-11-30T21:25:00.000Z",
  amountCents: 18000,
  paymentMethod: "cash",
  unpaidInvoice: null,
  ...parts,
});

const owner: BusinessActions = { [BUSINESS]: ["job.view_all", "job.create", "job.assign"] };
const tech: BusinessActions = { [BUSINESS]: ["job.accept", "job.update_status"] };

describe("Month detail rows open Past job (B314)", () => {
  it("Given the owner's Month detail, when they tap a done job, then Past job opens for that job and business", () => {
    const row = item();

    const route = historyRowRoute(row, owner);

    expect(route).toEqual(pastJobRoute(JOB, BUSINESS));
    expect(route).toEqual({
      pathname: "/past-job/[jobId]",
      params: { jobId: JOB, businessId: BUSINESS },
    });
  });

  it("Given the owner's Month detail, when they tap a canceled job, then it opens too, for who canceled it and why", () => {
    const row = item({ status: "canceled", amountCents: null, paymentMethod: null });

    const route = historyRowRoute(row, owner);

    expect(route).toEqual(pastJobRoute(JOB, BUSINESS));
  });

  it("Given a tech's Month detail, when they tap a done job, then nothing opens", () => {
    const row = item();

    const route = historyRowRoute(row, tech);

    expect(route).toBeNull();
  });
});
