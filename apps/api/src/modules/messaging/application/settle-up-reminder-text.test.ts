// Spec: agent-os/specs/2026-12-26-2340-settle-up-day-reminder (acceptance "Words (API, unit)"), B809.
import type { Cents } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { settleUpReminderText } from "./settle-up-reminder-text";

const tech = (techName: string | null, cents: number) => ({
  techId: `id-${techName}`,
  techName,
  balanceCents: cents as Cents,
});
const words = (...balances: ReturnType<typeof tech>[]) =>
  settleUpReminderText("Lock Pros", balances, "id-Olive");

describe("settleUpReminderText", () => {
  it('Given Dani owes $310 and Mike is owed $120.50, when the words are made, then they read "Settle-up day at Lock Pros" and "Dani owes you $310 · You owe Mike $120.50"', () => {
    expect(words(tech("Mike", 12050), tech("Dani", -31000))).toEqual({
      title: "Settle-up day at Lock Pros",
      body: "Dani owes you $310 · You owe Mike $120.50",
    });
  });

  it('Given five techs, when the words are made, then the three biggest show, then "2 more"', () => {
    const { body } = words(
      tech("Ann", -100),
      tech("Ben", 500),
      tech("Cal", -400),
      tech("Dan", 200),
      tech("Eve", -300),
    );

    expect(body).toBe("You owe Ben $5 · Cal owes you $4 · Eve owes you $3 · 2 more");
  });

  it('Given a tech whose name was erased, when the words are made, then they say "Removed person"', () => {
    expect(words(tech(null, -100)).body).toBe("Removed person owes you $1");
  });

  it("Given the reader has an own balance, when the words are made, then it is left out", () => {
    expect(words(tech("Olive", -90000), tech("Dani", -100)).body).toBe("Dani owes you $1");
  });
});
