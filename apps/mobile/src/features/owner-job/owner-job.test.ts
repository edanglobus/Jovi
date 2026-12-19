// Spec: agent-os/specs/2026-12-19-0335-job-percent-screens (B187), "Phone: Owner job". Design S.4
// (owner-job-given-back-default, Figma 208:8468). The screen is thin; what it shows is decided in
// owner-job.ts (plain TS). Assumed door of that file (ownerJobRoute is in routes.ts):
//   ownerJobRoute(jobId, businessId): the Owner job route, for router.push
//   ownerJobView(job, followPercent, { timeZone, now }): header, jobType, customerLine and rows
//     ({ key: "status" | "price" | "techShare", label, value, hint? }), in screen order
//   techShareLine(jobPercent, followPercent): the Tech share row's words
//   ownerJobState({ isPending, data, offline }) and ownerJobStateCard(state)
import type { JobDetail } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { ownerJobState, ownerJobStateCard, ownerJobView, techShareLine } from "./owner-job";
import { ownerJobRoute } from "./routes";

const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
const DANI = "0193b6a0-7c00-7000-8000-0000000000a1";

// Thursday 2026-12-17, 9:41 AM in Dallas; the job is at 2:00 PM the same day.
const ctx = { timeZone: "America/Chicago", now: new Date("2026-12-17T15:41:00.000Z") };

const job = (parts: Partial<JobDetail> = {}): JobDetail => ({
  id: JOB,
  number: 1042,
  businessId: BUSINESS,
  status: "accepted",
  urgent: false,
  scheduledAt: "2026-12-17T20:00:00.000Z",
  createdAt: "2026-12-17T14:00:00.000Z",
  leadSource: null,
  jobType: { name: "AC service call", icon: "fan" },
  techId: DANI,
  techName: "Dani",
  quotedPriceCents: 18000,
  jobPercent: 40,
  customer: {
    id: "0193b6a0-7c00-7000-8000-0000000000d1",
    name: "Maria Lopez",
    phone: "+12145550142",
    address: "412 Elm St, Dallas",
    notes: null,
  },
  timeline: [],
  openOffers: [],
  ...parts,
});

const rowOf = (view: ReturnType<typeof ownerJobView>, key: string) =>
  view.rows.find((row) => row.key === key);

describe("Owner job", () => {
  it("Given the owner's Jobs list, when they tap an open job, then the Owner job screen opens for that job", () => {
    const route = ownerJobRoute(JOB, BUSINESS);

    expect(route).toEqual({
      pathname: "/owner-job/[jobId]",
      params: { jobId: JOB, businessId: BUSINESS },
    });
  });

  it('Given an open job, when Owner job shows, then it has `#number · time`, the job type, `customer · address`, and the Status, Price ("Quoted on the phone") and Tech share rows', () => {
    const view = ownerJobView(job(), 35, ctx);

    expect(view.header).toBe("#1042 · Today 2:00 PM");
    expect(view.jobType).toBe("AC service call");
    expect(view.customerLine).toBe("Maria Lopez · 412 Elm St, Dallas");
    expect(view.rows.map((row) => row.key)).toEqual(["status", "price", "techShare"]);
    expect(view.rows.map((row) => row.label)).toEqual(["Status", "Price", "Tech share"]);
    expect(rowOf(view, "price")).toMatchObject({ value: "$180.00", hint: "Quoted on the phone" });
  });

  it("Given a job on another day, when Owner job shows, then the header reads `#number · Mon D time`", () => {
    const view = ownerJobView(job({ scheduledAt: "2026-12-19T20:00:00.000Z" }), 35, ctx);

    expect(view.header).toBe("#1042 · Dec 19 2:00 PM");
  });

  it("Given a job at 40%, when Owner job shows, then the Tech share row reads `40% · this job only`", () => {
    const view = ownerJobView(job({ jobPercent: 40 }), 35, ctx);

    expect(rowOf(view, "techShare")?.value).toBe("40% · this job only");
    expect(techShareLine(40, 35)).toBe("40% · this job only");
  });

  it("Given a job with no percent and a follow percent of 35, when Owner job shows, then the Tech share row reads `35% · business default`", () => {
    const view = ownerJobView(job({ jobPercent: null }), 35, ctx);

    expect(rowOf(view, "techShare")?.value).toBe("35% · business default");
    expect(techShareLine(null, 35)).toBe("35% · business default");
  });

  it("Given a job with no quoted price, when Owner job shows, then the Price row is not shown", () => {
    const view = ownerJobView(job({ quotedPriceCents: null }), 35, ctx);

    expect(view.rows.map((row) => row.key)).toEqual(["status", "techShare"]);
  });

  it("Given Owner job is loading, fails or is offline, when it shows, then it shows the loading, error with retry, or offline state card", () => {
    const loading = ownerJobState({ isPending: true, data: undefined, offline: false });
    const failed = ownerJobState({ isPending: false, data: undefined, offline: false });
    const offline = ownerJobState({ isPending: false, data: undefined, offline: true });
    const ready = ownerJobState({ isPending: false, data: job(), offline: false });

    expect([loading, failed, offline, ready]).toEqual(["loading", "failed", "offline", "ready"]);
    const cards = [
      ownerJobStateCard("loading"),
      ownerJobStateCard("failed"),
      ownerJobStateCard("offline"),
    ];
    expect(cards.map((card) => card.title.length > 0)).toEqual([true, true, true]);
    expect(new Set(cards.map((card) => card.title)).size).toBe(3);
    expect(cards.map((card) => card.action?.kind ?? null)).toEqual([null, "retry", "retry"]);
  });
});
