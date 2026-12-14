// Spec: agent-os/specs/2026-12-14-2034-tech-ledger-lines (B91, the words of one line)
import type { LedgerEntry } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { ledgerLine } from "./lines";

const me = "0193b6a0-7c00-7000-8000-0000000000a1";
const utc = { locale: "en-US", timeZone: "UTC" };

const entry = (parts: Partial<LedgerEntry> = {}): LedgerEntry => ({
  id: "0193b6a0-7c00-7000-8000-0000000000e1",
  techId: me,
  jobId: "0193b6a0-7c00-7000-8000-0000000000c1",
  kind: "job",
  cents: 1250,
  createdBy: null,
  createdAt: "2026-12-14T15:00:00.000Z",
  ...parts,
});

describe("ledgerLine", () => {
  it('Given a job entry, when it shows, then it reads "Job", its date, and its amount from the tech\'s side: "+$X" when the business owes the tech more, "−$X" when the tech owes the business more', () => {
    const owedToTech = entry({ kind: "job", cents: 1250 });
    const owedToBusiness = entry({ kind: "job", cents: -43000 });

    const plus = ledgerLine(owedToTech, utc);
    const minus = ledgerLine(owedToBusiness, utc);

    expect(plus).toEqual({ title: "Job", date: "Dec 14, 2026", amount: "+$12.50" });
    expect(minus).toEqual({ title: "Job", date: "Dec 14, 2026", amount: "−$430.00" });
  });

  it('Given a correction entry, when it shows, then it reads "Amount corrected", its date and its signed amount the same way', () => {
    const up = entry({ kind: "correction", cents: 500, createdAt: "2026-12-10T09:30:00.000Z" });
    const down = entry({ kind: "correction", cents: -2599, createdAt: "2026-12-10T09:30:00.000Z" });

    const upLine = ledgerLine(up, utc);
    const downLine = ledgerLine(down, utc);

    expect(upLine).toEqual({ title: "Amount corrected", date: "Dec 10, 2026", amount: "+$5.00" });
    expect(downLine).toEqual({
      title: "Amount corrected",
      date: "Dec 10, 2026",
      amount: "−$25.99",
    });
  });

  it('Given a zero or whole-dollar entry, when it shows, then the amount still has cents ("$0.00", "+$40.00") and no rounding', () => {
    const zero = entry({ cents: 0 });
    const whole = entry({ cents: 4000 });
    const odd = entry({ cents: -1 });

    const amounts = [zero, whole, odd].map((one) => ledgerLine(one, utc).amount);

    expect(amounts).toEqual(["$0.00", "+$40.00", "−$0.01"]);
  });
});
