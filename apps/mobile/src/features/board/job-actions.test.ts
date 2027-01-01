// Spec: agent-os/specs/2026-12-15-1805-cancel-taken-job-app (B220): Job actions on Today.
import type { BoardJob, BusinessActions } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { ownerJobRoute } from "../owner-job";
import { jobActions } from "./job-actions";

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const B = "0193b6a0-7c00-7000-8000-00000000000b";
const ANN = "0193b6a0-7c00-7000-8000-0000000000a1";
const OWNER = "0193b6a0-7c00-7000-8000-0000000000a9";

const job = (status: BoardJob["status"], tech: { id: string; name: string } | null): BoardJob => ({
  id: "0193b6a0-7c00-7000-8000-0000000000c1",
  number: 1001,
  customerName: null,
  status,
  urgent: false,
  scheduledAt: null,
  jobType: { name: "Car lockout", icon: "car" },
  techId: tech?.id ?? null,
  techName: tech?.name ?? null,
  since: "2026-12-15T15:00:00.000Z",
  offeredTo: 0,
  amountCents: null,
});

const annsJob = job("on_the_way", { id: ANN, name: "Ann" });

const JOB = annsJob.id;
const MANAGER: BusinessActions[string] = ["job.view_all", "job.cancel", "team.manage"];
const me = {
  userId: OWNER,
  jobRoute: (businessId: string, jobId: string) =>
    ({ pathname: "/job/[jobId]", params: { jobId, businessId } }) as const,
};

// Spec: agent-os/specs/2026-12-24-0040-phone-today-v4 (B352): the sheet got Open the job, and is null when
// the person may do neither. Which rows open it: needs-you.test.ts and techs.test.ts.
// Assumed door: jobActions(job, businessId, businesses, me) gives { title, status, open, cancel } or null.
describe("Job actions (Today)", () => {
  it("Given a tech's job, when the owner taps it, then Job actions opens with the customer and the job type, its status and who has it", () => {
    const later = job("accepted", { id: ANN, name: "Ann" });

    const sheets = [annsJob, later].map((one) => jobActions(one, A, { [A]: MANAGER }, me));

    const named = jobActions({ ...annsJob, customerName: "Grace Kim" }, A, { [A]: MANAGER }, me);

    expect(sheets.map((sheet) => sheet?.status)).toEqual(["On the way, Ann", "Accepted, Ann"]);
    expect(sheets[0]?.title).toMatch(/^Car lockout\W+1001$/);
    expect(named?.title).toBe("Grace Kim, Car lockout");
  });

  it("Given a late, on a job or later job, when it is tapped, then Job actions opens with Open the job and Cancel job; each only when the person may", () => {
    const both = jobActions(annsJob, A, { [A]: MANAGER, [B]: [] }, me);
    const openOnly = jobActions(annsJob, A, { [A]: ["job.view_all", "team.manage"] }, me);
    const cancelOnly = jobActions(annsJob, A, { [A]: ["job.view_all", "job.cancel"] }, me);
    const neither = jobActions(annsJob, A, { [A]: ["job.view_all"], [B]: MANAGER }, me);

    expect(both).toMatchObject({
      open: { title: "Open the job", href: ownerJobRoute(JOB, A) },
      cancel: { title: "Cancel job", subtitle: "Closes the job. No money moves." },
    });
    expect(openOnly).toMatchObject({ open: { title: "Open the job" }, cancel: null });
    expect(cancelOnly).toMatchObject({ open: null, cancel: { title: "Cancel job" } });
    expect(neither).toBeNull();
  });

  it("Given a job a tech holds, when the owner taps it, then Job actions has Change tech; not for a job nobody holds, nor for who may not assign (B786)", () => {
    const owner: BusinessActions = { [A]: [...MANAGER, "job.assign"] };
    const held = (["accepted", "on_the_way", "arrived"] as const).map((status) =>
      jobActions(job(status, { id: ANN, name: "Ann" }), A, owner, me),
    );

    expect(held.map((sheet) => sheet?.change)).toEqual(
      held.map(() => ({
        title: "Change tech",
        href: {
          pathname: "/who-takes-it/[jobId]",
          params: { jobId: JOB, businessId: A, change: "yes" },
        },
      })),
    );
    expect(jobActions(job("new", null), A, owner, me)?.change).toBeNull();
    expect(jobActions(annsJob, A, { [A]: MANAGER }, me)?.change).toBeNull();
  });
});
