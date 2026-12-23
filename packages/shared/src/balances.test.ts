// Spec: agent-os/specs/2026-12-15-0715-web-money (Shared balance logic, moved down from the phone, B102)
import { describe, expect, it } from "vitest";
import {
  type Balance,
  balanceBusinesses,
  balanceTotals,
  compareBalances,
  seesOwnOnly,
  settleSide,
} from "./index";

const row = (techId: string, techName: string | null, balanceCents: number): Balance => ({
  techId,
  techName,
  balanceCents,
});

describe("balanceTotals", () => {
  it("Given Dani -41650, Mike -18000 and Carlos 6300, when `balanceTotals` runs, then owed to you is 59650 from Dani and Mike, and you owe is 6300 to Carlos", () => {
    const balances = [
      row("a1", "Dani", -41650),
      row("a2", "Mike", -18000),
      row("a3", "Carlos", 6300),
    ];

    const totals = balanceTotals(balances);

    expect(totals.owedToYou.cents).toBe(59650);
    expect(totals.owedToYou.techs.map((one) => one.techName)).toEqual(["Dani", "Mike"]);
    expect(totals.youOwe.cents).toBe(6300);
    expect(totals.youOwe.techs.map((one) => one.techName)).toEqual(["Carlos"]);
  });
});

describe("compareBalances", () => {
  it("Given balances, when `compareBalances` sorts them, then the largest amount comes first, ties go by name, and $0 techs come last", () => {
    const balances = [
      row("a0", "Sara", 0),
      row("a1", "Zed", -5000),
      row("a2", "Carlos", 6300),
      row("a3", "Ann", 5000),
      row("a4", "Dani", -41650),
    ];

    const sorted = [...balances].sort(compareBalances);

    expect(sorted.map((one) => one.techName)).toEqual(["Dani", "Carlos", "Ann", "Zed", "Sara"]);
  });
  it("Given a tech with no name tied on amount with named techs, when `compareBalances` sorts them, then the unnamed tech comes after them (the phone's old order)", () => {
    const balances = [
      row("a1", null, -5000),
      row("a2", "Ann", -5000),
      row("a3", "Zed", 5000),
      row("a4", null, 0),
      row("a5", "Sara", 0),
    ];

    const sorted = [...balances].sort(compareBalances);

    expect(sorted.map((one) => one.techId)).toEqual(["a2", "a3", "a1", "a5", "a4"]);
  });
});

describe("settleSide", () => {
  it('Given a balance below 0, above 0 and at 0, when `settleSide` runs, then it answers "received", "paid" and null', () => {
    const sides = [settleSide(-41650), settleSide(6300), settleSide(0)];

    expect(sides).toEqual(["received", "paid", null]);
  });
});

// Spec: agent-os/specs/2026-12-23-2125-phone-my-month (B462): the rule of Money's own balance cards, moved
// here from the phone, as My month needs it too.
describe("an employer", () => {
  it("Given `balance.view_own` and not `balance.view_all`, then the business is an employer, and the list is by id", () => {
    const businesses = {
      b2: ["balance.view_own", "job.accept"],
      b1: ["balance.view_own"],
      b3: ["job.create"],
      b4: ["balance.view_own", "balance.view_all"],
    } as const;

    const rights = Object.values(businesses).map(seesOwnOnly);

    expect(rights).toEqual([true, true, false, false]);
    expect(balanceBusinesses(businesses as never)).toEqual(["b1", "b2"]);
  });
});
