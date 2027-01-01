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
    const nameless = job({ customerName: null, address: null });

    const rows = [true, false].map((canSeeCustomers) =>
      settleRow("customers", nameless, { ...words, canSeeCustomers }),
    );

    expect(rows.map((row) => row.name)).toEqual(["Removed customer", "Job 1042"]);
  });

  it("Given a customer who was saved with no name, then the job is named by its number, not as a removed customer", () => {
    const row = settleRow("customers", job({ customerName: null, address: "8 Elm St" }), {
      ...words,
      canSeeCustomers: true,
    });

    expect(row.name).toBe("Job 1042");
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

// B738: agent-os/specs/2026-12-26-0900-tax-on-top/b738.md. W10 and W12 need the group's last
// settle-up, so they are on the whole page, in jobs-to-settle.dom.test.tsx.
describe("jobs to settle with tax", () => {
  const amountOf = (parts: Partial<JobToSettle>) =>
    settleRow("customers", job(parts), words).amount;

  it('W11. Given a taxed job\'s unpaid invoice, with the same tax or another, then its row says "Invoice 1042" and nothing of tax', () => {
    const invoice = { id: TECH, number: 1042, days: 3 };

    const same = amountOf({ cents: 10_800, taxCents: 800, invoice });
    // The job has 8% tax, its invoice 5%.
    const other = amountOf({ cents: 10_500, taxCents: 800, invoice });

    expect(same).toEqual({ top: "$108.00", bottom: "Invoice 1042" });
    expect(other).toEqual({ top: "$105.00", bottom: "Invoice 1042" });
  });

  it("W15. Given `taxCents` 0, null or left out, then a row to settle reads exactly as today", () => {
    const owing: Partial<JobToSettle> = { owes: "tech", cents: -6_000, invoice: null };

    const invoiced = [{ taxCents: 0 }, { taxCents: null }, {}].map(amountOf);
    const owed = [{ taxCents: 0 }, { taxCents: null }, {}].map((tax) =>
      amountOf({ ...owing, ...tax }),
    );

    expect(invoiced).toEqual(Array(3).fill({ top: "$95.00", bottom: "Invoice 1021" }));
    expect(owed).toEqual(Array(3).fill({ top: "$60.00", bottom: "Owes you" }));
  });

  it("W16. Given a caller without `job.view_all` (`taxCents` null), then jobs to settle says nothing of tax", () => {
    const owing: Partial<JobToSettle> = { owes: "tech", cents: -6_800, invoice: null };

    const seesAll = amountOf({ ...owing, taxCents: 800 });
    const without = amountOf({ ...owing, taxCents: null, techPercent: null });

    expect(seesAll.bottom).toBe("Owes you, includes $8.00 tax");
    expect(without.bottom).toBe("Owes you");
  });
});

// B783: agent-os/specs/2026-12-26-2240-unpaid-invoice-tax
describe("jobs to settle: an unpaid invoice's own tax", () => {
  const rowOf = (taxCents: number | null | undefined, jobTaxCents = 800) =>
    settleRow(
      "customers",
      job({
        cents: 10_500,
        taxCents: jobTaxCents,
        invoice: {
          id: TECH,
          number: 1042,
          days: 3,
          ...(taxCents === undefined ? {} : { taxCents }),
        },
      }),
      words,
    );
  const said = ({ amount, saysTax }: ReturnType<typeof rowOf>) => [amount.bottom, saysTax];

  it('W1. Given an unpaid invoice with $5.00 tax on a job with $8.00, then its row says "Invoice 1042, includes $5.00 tax", asks for the wide column, and the amount is as before', () => {
    const row = rowOf(500);

    expect(row.amount).toEqual({ top: "$105.00", bottom: "Invoice 1042, includes $5.00 tax" });
    expect(row.saysTax).toBe(true);
  });

  it('W2. Given an unpaid invoice whose `taxCents` is 0 or left out, also on a taxed job, then its row says only "Invoice 1042"', () => {
    const rows = [rowOf(0), rowOf(undefined), rowOf(0, 0), rowOf(undefined, 0)];
    // Beside them, so the test can't pass while no invoice tax is ever named.
    const taxed = rowOf(500);

    expect(rows.map(said)).toEqual(Array(4).fill(["Invoice 1042", false]));
    expect(said(taxed)).toEqual(["Invoice 1042, includes $5.00 tax", true]);
  });

  it('P4. Given an invoice whose `taxCents` is null, then its row says only "Invoice 1042"', () => {
    const hidden = rowOf(null);
    // Beside it, so the test can't pass while no invoice tax is ever named.
    const seen = rowOf(500);

    expect(said(hidden)).toEqual(["Invoice 1042", false]);
    expect(said(seen)).toEqual(["Invoice 1042, includes $5.00 tax", true]);
  });
});

// Spec: agent-os/specs/2026-12-29-1700-close-not-paid (B933)
describe("jobs to settle: closed as not paid", () => {
  const notPaid = { amountCents: 20_000, taxBasisPoints: 825, taxCents: 1650, totalCents: 21_650 };
  const noPrice = { amountCents: null, taxBasisPoints: null, taxCents: null, totalCents: null };
  const rowOf = (parts: Partial<JobToSettle>) =>
    settleRow("customers", job({ owes: "customer", invoice: null, ...parts }), words);

  it("Given one with a price and one without, then the amounts are what is owed over Not paid, and No price yet", () => {
    expect(rowOf({ cents: 21_650, notPaid }).amount).toEqual({
      top: "$216.50",
      bottom: "Not paid",
    });
    expect(rowOf({ cents: 0, owes: null, notPaid: noPrice }).amount).toEqual({
      top: "No price yet",
      bottom: "Not paid",
    });
  });

  it("Given the owner's own job, then it says Owned by you and nothing of a share (B964)", () => {
    const own = settleRow(
      "customers",
      job({ techId: TECH, techName: "Olive Carter", techPercent: null, notPaid, cents: 21_650 }),
      { ...words, me: TECH },
    );
    expect(own.tech).toEqual({ top: "Owned by you" });
  });

  it("Given its invoice was sent too, then the row names the invoice, and Mark paid is still the job's", () => {
    const row = rowOf({ cents: 21_650, notPaid, ...waitingInvoice });

    expect(row.amount).toEqual({ top: "$216.50", bottom: "Invoice 1042" });
    expect(row.unpaidJob?.notPaid).toEqual(notPaid);
  });
});
const waitingInvoice = {
  invoice: { id: "0193b6a0-7c00-7000-8000-000000000901", number: 1042, days: 3 },
};
