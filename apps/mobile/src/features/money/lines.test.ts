// Spec: agent-os/specs/2026-12-14-2034-tech-ledger-lines (B91), 2026-12-15-0142-ledger-line-labels (B142)
import type { ListedLedgerEntry } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { ledgerLine } from "./lines";

const me = "0193b6a0-7c00-7000-8000-0000000000a1";
const utc = { locale: "en-US", timeZone: "UTC" };

const entry = (parts: Partial<ListedLedgerEntry> = {}): ListedLedgerEntry => ({
  id: "0193b6a0-7c00-7000-8000-0000000000e1",
  techId: me,
  jobId: "0193b6a0-7c00-7000-8000-0000000000c1",
  kind: "job",
  cents: 1250,
  createdBy: null,
  reason: null,
  createdAt: "2026-12-14T15:00:00.000Z",
  jobTypeName: null,
  jobNumber: null,
  pay: null,
  ...parts,
});

describe("ledgerLine", () => {
  it('Given a job entry, when it shows, then it reads "Job", its date, and its amount from the tech\'s side: "+$X" when the business owes the tech more, "−$X" when the tech owes the business more', () => {
    const owedToTech = entry({ kind: "job", cents: 1250 });
    const owedToBusiness = entry({ kind: "job", cents: -43000 });

    const plus = ledgerLine(owedToTech, utc, { isOwner: true });
    const minus = ledgerLine(owedToBusiness, utc, { isOwner: true });

    expect(plus).toEqual({ title: "Job", detail: "Dec 14, 2026", amount: "+$12.50" });
    expect(minus).toEqual({ title: "Job", detail: "Dec 14, 2026", amount: "−$430.00" });
  });

  it('Given a correction entry, when it shows, then it reads "Amount corrected", its date and its signed amount the same way', () => {
    const up = entry({ kind: "correction", cents: 500, createdAt: "2026-12-10T09:30:00.000Z" });
    const down = entry({ kind: "correction", cents: -2599, createdAt: "2026-12-10T09:30:00.000Z" });

    const upLine = ledgerLine(up, utc, { isOwner: true });
    const downLine = ledgerLine(down, utc, { isOwner: true });

    expect(upLine).toEqual({ title: "Amount corrected", detail: "Dec 10, 2026", amount: "+$5.00" });
    expect(downLine).toEqual({
      title: "Amount corrected",
      detail: "Dec 10, 2026",
      amount: "−$25.99",
    });
  });

  it('Given a zero or whole-dollar entry, when it shows, then the amount still has cents ("$0.00", "+$40.00") and no rounding', () => {
    const zero = entry({ cents: 0 });
    const whole = entry({ cents: 4000 });
    const odd = entry({ cents: -1 });

    const amounts = [zero, whole, odd].map((one) => ledgerLine(one, utc, { isOwner: true }).amount);

    expect(amounts).toEqual(["$0.00", "+$40.00", "−$0.01"]);
  });

  it('Given a job entry with type "Repair", when it shows, then it reads "Repair", its date and its signed amount', () => {
    const line = ledgerLine(entry({ kind: "job", cents: -4300, jobTypeName: "Repair" }), utc, {
      isOwner: true,
    });

    expect(line).toEqual({ title: "Repair", detail: "Dec 14, 2026", amount: "−$43.00" });
  });

  it('Given a correction entry with type "Repair", when it shows, then it reads "Amount corrected" with "Repair · <date>" and its signed amount', () => {
    const one = entry({
      kind: "correction",
      cents: 500,
      jobTypeName: "Repair",
      createdAt: "2026-12-10T09:30:00.000Z",
    });

    const line = ledgerLine(one, utc, { isOwner: true });

    expect(line).toEqual({
      title: "Amount corrected",
      detail: "Repair · Dec 10, 2026",
      amount: "+$5.00",
    });
  });

  it('Given an entry with no type name, when it shows, then it reads "Job" or "Amount corrected" with its date, as before', () => {
    const job = ledgerLine(entry({ kind: "job", jobTypeName: null }), utc, { isOwner: true });
    const correction = ledgerLine(entry({ kind: "correction", jobTypeName: null }), utc, {
      isOwner: true,
    });

    expect(job).toMatchObject({ title: "Job", detail: "Dec 14, 2026" });
    expect(correction).toMatchObject({ title: "Amount corrected", detail: "Dec 14, 2026" });
  });
});

// Spec: agent-os/specs/2026-12-27-0140-eighteen-design-changes (3)
describe("why a line is this much", () => {
  const cashToTech = entry({
    cents: -9100,
    jobTypeName: "House lockout",
    jobNumber: 1007,
    pay: { paidTo: "tech", paymentMethod: "cash", paidCents: 14000, techShareCents: 4900 },
  });
  const cardToBusiness = entry({
    cents: 5250,
    jobTypeName: "Rekey",
    jobNumber: 1002,
    pay: { paidTo: "business", paymentMethod: "card", paidCents: 15000, techShareCents: 5250 },
  });

  it("Given a job line, then it names the job's number, and says what was paid, to whom, and what the tech keeps", () => {
    const lines = [cashToTech, cardToBusiness].map((one) => ledgerLine(one, utc, {}));

    expect(lines.map(({ title, detail }) => [title, detail])).toEqual([
      ["House lockout · #1007", "You took $140 cash, keep $49"],
      ["Rekey · #1002", "The business was paid $150, you keep $52.50"],
    ]);
  });

  it("Given the owner reads a tech's lines, then the words are about the tech", () => {
    const lines = [cashToTech, cardToBusiness].map((one) =>
      ledgerLine(one, utc, { isOwner: true }),
    );

    expect(lines.map(({ detail }) => detail)).toEqual([
      "They took $140 cash, keep $49",
      "You were paid $150, they keep $52.50",
    ]);
  });

  it("Given money taken another way than cash, then the line leaves the way out", () => {
    const byZelle = entry({
      ...cashToTech,
      pay: { paidTo: "tech", paymentMethod: "zelle", paidCents: 14000, techShareCents: 4900 },
    });

    expect(ledgerLine(byZelle, utc, {}).detail).toBe("You took $140, keep $49");
  });

  it.each([
    ["nothing was paid", { paidCents: 0, techShareCents: 0 }],
    ["the parts cost more than the job", { paidCents: 5000, techShareCents: -1000 }],
  ])("Given %s, or a correction, then the date stays", (_case, money) => {
    const odd = entry({
      ...cashToTech,
      pay: { paidTo: "tech", paymentMethod: "cash", ...money },
    });
    const correction = entry({ kind: "correction", jobTypeName: "Rekey", jobNumber: 1002 });

    expect(ledgerLine(odd, utc, {}).detail).toBe("Dec 14, 2026");
    expect(ledgerLine(correction, utc, {}).detail).toBe("Rekey · #1002 · Dec 14, 2026");
  });

  it("Given the tech owes the business, then a line that adds to it has no sign, and one that takes off it has a minus", () => {
    const amounts = (balance: "you_owe" | "owed_to_you" | "settled") =>
      [cashToTech, cardToBusiness].map((one) => ledgerLine(one, utc, { balance }).amount);

    expect(amounts("you_owe")).toEqual(["$91.00", "−$52.50"]);
    expect(amounts("owed_to_you")).toEqual(["−$91.00", "$52.50"]);
    expect(amounts("settled")).toEqual(["−$91.00", "+$52.50"]);
  });
});
