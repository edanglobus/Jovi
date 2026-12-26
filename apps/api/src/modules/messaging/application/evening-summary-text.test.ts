// Spec: agent-os/specs/2026-12-20-1800-evening-summary (acceptance "Push words (API, unit)"), B294.
import type { Cents } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { eveningSummaryText } from "./evening-summary-text";

const cents = (n: number) => n as Cents;

describe("eveningSummaryText", () => {
  it('Given "Lock Pros" with 5 done, cash $800 and card $440, 3 open and 1 stuck, when eveningSummaryText runs, then the title is "Lock Pros today" and the body is "5 jobs done · $1,240 in: cash $800, card $440 · 3 open · 1 stuck"', () => {
    const summary = {
      day: "2026-12-20",
      jobsDone: 5,
      moneyIn: [
        { method: "cash" as const, cents: cents(80000) },
        { method: "card" as const, cents: cents(44000) },
      ],
      open: 3,
      stuck: 1,
    };

    const text = eveningSummaryText("Lock Pros", summary);

    expect(text).toEqual({
      title: "Lock Pros today",
      body: "5 jobs done · $1,240 in: cash $800, card $440 · 3 open · 1 stuck",
    });
  });

  it('Given 1 done job of $95.50 by Zelle, 0 open and 0 stuck, when eveningSummaryText runs, then the body is "1 job done · $95.50 in: zelle $95.50 · 0 open"', () => {
    const summary = {
      day: "2026-12-20",
      jobsDone: 1,
      moneyIn: [{ method: "zelle" as const, cents: cents(9550) }],
      open: 0,
      stuck: 0,
    };

    const text = eveningSummaryText("Lock Pros", summary);

    expect(text.body).toBe("1 job done · $95.50 in: zelle $95.50 · 0 open");
  });

  // Spec: agent-os/specs/2026-12-26-0900-tax-on-top/b721.md: the database puts the tax in each method's cents.
  it("R18. Given taxed jobs, when eveningSummaryText runs, then the total in the body equals its methods' sum, to the cent", () => {
    const summary = {
      day: "2026-12-26",
      jobsDone: 2,
      moneyIn: [
        { method: "cash" as const, cents: cents(10800) },
        { method: "card" as const, cents: cents(3248) },
      ],
      open: 0,
      stuck: 0,
    };

    const text = eveningSummaryText("Lock Pros", summary);

    expect(text.body).toBe("2 jobs done · $140.48 in: cash $108, card $32.48 · 0 open");
  });

  it('Given nothing done, when eveningSummaryText runs, then the body starts with "No jobs done" and has no money part', () => {
    const summary = { day: "2026-12-20", jobsDone: 0, moneyIn: [], open: 2, stuck: 0 };

    const text = eveningSummaryText("Lock Pros", summary);

    expect(text.body.startsWith("No jobs done")).toBe(true);
    expect(text.body).not.toContain("$");
    expect(text.body).not.toContain(" in:");
  });
});
