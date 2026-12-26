// Spec: agent-os/specs/2026-12-25-2330-jobs-to-settle (B670): the words the screen's own test has no case for.
import type { JobsToSettle, JobToSettle, SettleGroup } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { settleGroupView, settleJobView, toSettleView } from "./jobs-to-settle";
import { payRefusal } from "./mark-paid";

const TECH = "0193b6a0-7c00-7000-8000-0000000000a1";
const look = {
  timeZone: "America/Chicago" as string | undefined,
  now: new Date("2026-12-22T20:10:00.000Z"),
  actions: ["balance.view_all", "customer.view", "settlement.manage"],
};
const job = (parts: Partial<JobToSettle> = {}): JobToSettle => ({
  jobId: "0193b6a0-7c00-7000-8000-000000000001",
  jobNumber: 1042,
  jobTypeName: "Rekey",
  customerName: "Oak Cafe",
  address: null,
  closedAt: "2026-12-22T03:00:00.000Z",
  techId: TECH,
  techName: "Dani",
  techPercent: null,
  settledAt: null,
  bothOpen: false,
  cents: 9_500,
  owes: "business",
  invoice: null,
  ...parts,
});
const list: JobsToSettle = {
  counts: { all: 0, techs: 0, customers: 0 },
  totals: { techsOweCents: 0, youOweCents: 0, customersOweCents: 0 },
  groups: [],
};

describe("jobs to settle in words", () => {
  it("Given an invoice sent today, 7 and 8 days ago, then its line says so, and only past 7 days is late", () => {
    const rows = [0, 7, 8].map((days) =>
      settleJobView(job({ invoice: { id: TECH, number: 1021, days } }), look),
    );

    expect(rows.map(({ line, isLate }) => [line, isLate])).toEqual([
      ["$95.00 · today", false],
      ["$95.00 · 7 days", false],
      ["$95.00 · 8 days", true],
    ]);
  });

  it("Given the business zone is not read yet, then no day shows; once it is, the day is the business's", () => {
    const lines = [undefined, look.timeZone].map(
      (timeZone) => settleJobView(job(), { ...look, timeZone }).line,
    );

    expect(lines).toEqual(["Rekey", "Rekey · Mon, Dec 21"]);
  });

  it("Given a person without `customer.view`, then the job is named by its number", () => {
    const { title } = settleJobView(job({ customerName: null }), { ...look, actions: [] });

    expect(title).toBe("Job 1042");
  });

  it("Given a balance with no job, or an even one, then the band says only what is true", () => {
    const group = (parts: Partial<SettleGroup>): SettleGroup => ({
      kind: "tech",
      techId: TECH,
      techName: "Dani",
      totalCents: -500,
      jobCount: 0,
      settledAt: "2026-12-18T23:00:00.000Z",
      jobs: [],
      ...parts,
    });

    const bands = [group({}), group({ totalCents: 0, jobCount: 2 })].map((one) =>
      settleGroupView(one, look),
    );

    expect(bands.map(({ title, line, settle }) => [title, line, settle !== null])).toEqual([
      ["Dani owes $5.00", undefined, true],
      ["You and Dani are even", "2 jobs since Fri, Dec 18", false],
    ]);
  });

  it("Given a list read yesterday and a failed read, then its day shows with the time and nothing can be sent", () => {
    const read = {
      data: list,
      isPending: false,
      dataUpdatedAt: Date.parse("2026-12-21T20:10:00Z"),
    };

    const views = ["service_unavailable", "internal_error"].map((errorCode) =>
      toSettleView({ ...read, errorCode }, false, look),
    );

    expect(views).toEqual([
      { state: "ready", list, saved: "No connection. Saved Dec 21 · 2:10 PM", canSend: false },
      { state: "ready", list, saved: "Couldn't refresh. Saved Dec 21 · 2:10 PM", canSend: false },
    ]);
  });
});

describe("Mark paid refused", () => {
  it("Given a refusal, then it says why; given a failure that may pass, then Try again stays", () => {
    const lines = ["invoice_paid", "permission_denied", "internal_error", null].map(payRefusal);

    expect(lines).toEqual([
      "This invoice is already marked paid",
      "You don't have access to do this",
      null,
      null,
    ]);
  });
});
