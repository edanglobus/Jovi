// Spec: agent-os/specs/2026-12-25-2330-jobs-to-settle (B670): the words the page's own test has no case for.
import type { JobToSettle, SettleGroup } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { settleGroupWords, settleRow } from "./jobs-to-settle";

const ZONE = "America/Chicago";
const TECH = "0193b6a0-7c00-7000-8000-0000000000a1";
const words = { now: new Date("2026-12-22T20:10:00.000Z"), timeZone: ZONE, canSeeCustomers: true };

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
  owes: "customer",
  invoice: { id: TECH, number: 1021, days: 0 },
  ...parts,
});
const waiting = (days: number) =>
  settleRow("customers", job({ invoice: { id: TECH, number: 1021, days } }), words).day;

describe("jobs to settle in words", () => {
  it("Given an invoice sent today, 7 and 8 days ago, then it says so, and only past 7 days in amber", () => {
    const days = [0, 1, 7, 8].map(waiting);

    expect(days).toEqual([
      { top: "Mon, Dec 21", bottom: "Sent today" },
      { top: "Mon, Dec 21", bottom: "Waiting 1 day" },
      { top: "Mon, Dec 21", bottom: "Waiting 7 days" },
      { top: "Mon, Dec 21", bottom: "Waiting 8 days", tone: "warning" },
    ]);
  });

  it("Given a job with no split, then nothing is said about settling it with the tech", () => {
    const rows = [job(), job({ techId: null, techName: null })].map((one) =>
      settleRow("customers", one, words),
    );

    expect(rows.map((row) => row.tech)).toEqual([{ top: "Dani" }, { top: "—" }]);
  });

  it("Given a person without `customer.view`, then the job is named by its number, not as a removed customer", () => {
    const nameless = job({ customerName: null });

    const rows = [true, false].map((canSeeCustomers) =>
      settleRow("customers", nameless, { ...words, canSeeCustomers }),
    );

    expect(rows.map((row) => row.name)).toEqual(["Removed customer", "Job 1042"]);
  });

  it("Given a tech with no settle-up yet, no job or an even balance, then the band says only what is true", () => {
    const group = (parts: Partial<SettleGroup>): SettleGroup => ({
      kind: "tech",
      techId: TECH,
      techName: "Dani",
      totalCents: -500,
      jobCount: 1,
      settledAt: null,
      jobs: [],
      ...parts,
    });

    const bands = [
      group({}),
      group({ jobCount: 0, settledAt: "2026-12-18T23:00:00.000Z" }),
      group({ totalCents: 0, jobCount: 2 }),
    ].map((one) => settleGroupWords(one, ZONE));

    expect(bands.map(({ title, note, tech }) => [title, note, tech !== null])).toEqual([
      ["Dani owes $5.00", "1 job", true],
      ["Dani owes $5.00", undefined, true],
      ["You and Dani are even", "2 jobs", false],
    ]);
  });
});
