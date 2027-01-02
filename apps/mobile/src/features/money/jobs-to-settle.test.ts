// Spec: agent-os/specs/2026-12-25-2330-jobs-to-settle (B670): the words the screen's own test has no case for.
import type { JobsToSettle, JobToSettle, SettleGroup } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { moneyWaiting, settleGroupView, settleJobView, toSettleView } from "./jobs-to-settle";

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
      ["$95.00, today", false],
      ["$95.00, 7 days", false],
      ["$95.00, 8 days", true],
    ]);
  });

  // Spec: agent-os/specs/2026-12-29-1700-close-not-paid (B933)
  it("Given a job closed as not paid, then Mark paid is the job's, also with an invoice, and with no price it says so", () => {
    const notPaid = { amountCents: 16_000, taxBasisPoints: null, taxCents: 0, totalCents: 16_000 };
    const invoice = { id: TECH, number: 1021, days: 7 };
    const [plain, sent, noPrice] = [
      job({ notPaid, cents: 16_000, owes: null }),
      job({ notPaid, invoice, cents: 16_000, owes: null }),
      job({ notPaid: { ...notPaid, amountCents: null, totalCents: null }, cents: 0, owes: null }),
    ].map((one) => settleJobView(one, look));

    expect(plain).toMatchObject({
      line: "$160.00, Mon, Dec 21",
      amount: null,
      toPay: { job: { techId: TECH, customerName: "Oak Cafe", notPaid } },
    });
    expect(sent).toMatchObject({ line: "$160.00, 7 days", toPay: { job: { notPaid } } });
    expect(noPrice?.line).toBe("No price yet, Mon, Dec 21");
  });

  it("Given the business zone is not read yet, then no day shows; once it is, the day is the business's", () => {
    const lines = [undefined, look.timeZone].map(
      (timeZone) => settleJobView(job(), { ...look, timeZone }).line,
    );

    expect(lines).toEqual(["Rekey", "Rekey, Mon, Dec 21"]);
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
      { state: "ready", list, saved: "No connection. Saved Dec 21, 2:10 PM", canSend: false },
      { state: "ready", list, saved: "Couldn't refresh. Saved Dec 21, 2:10 PM", canSend: false },
    ]);
  });
});

// Spec: agent-os/specs/2027-01-02-0000-iphone-test-notes (B997)
describe("what waits in Money, for More", () => {
  const group = {} as SettleGroup;
  const owed = (customersOweCents: number | null, groups = [group]) => ({
    ...list,
    groups,
    totals: { ...list.totals, customersOweCents },
  });
  it("Given customers owe, then how much, and something waits; with two businesses no amount, as money is never added across them", () => {
    expect(moneyWaiting([owed(124_000)])).toEqual({
      isWaiting: true,
      toCollect: "$1,240 to collect",
    });
    expect(moneyWaiting([owed(100_000), owed(24_000)])).toEqual({
      isWaiting: true,
      toCollect: null,
    });
  });

  it("Given nothing to settle, nothing read yet, or no right to see it, then no sign and no amount", () => {
    expect(moneyWaiting([])).toEqual({ isWaiting: false, toCollect: null });
    expect(moneyWaiting([owed(null, [])])).toEqual({ isWaiting: false, toCollect: null });
  });
});
