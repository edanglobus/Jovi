// Spec: agent-os/specs/2026-12-19-1200-tech-balance-loading-title (B289): the tech balance title
// comes from a loaded row only.
// Also 2026-12-27-0200-phone-getting-around (B820): the title is the name, the card says who owes. Mike has a name; Dani was erased (null name, B283).
import type { ListedBalance, PermissionKey } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { canCloseWeek, techBalanceHead } from "./owner-balances";

const DANI = "0193b6a0-7c00-7000-8000-0000000000a1";
const MIKE = "0193b6a0-7c00-7000-8000-0000000000a2";
const CARLOS = "0193b6a0-7c00-7000-8000-0000000000a3";

const owner: PermissionKey[] = ["balance.view_own", "balance.view_all", "settlement.manage"];

const balance = (techId: string, techName: string | null, balanceCents: number): ListedBalance => ({
  techId,
  techName,
  balanceCents,
  jobs: 1,
  settledAt: null,
});

describe("techBalanceHead", () => {
  it('Given balances still loading, when Olivia opens Mike\'s balance, then there is no title (the loading state card shows) and nothing says "Removed person"', () => {
    const balances = undefined;

    const head = techBalanceHead(balances, MIKE);

    expect(head).toBeNull();
  });

  it('Given balances failed or offline with nothing read, when Olivia opens Mike\'s balance, then there is no title and nothing says "Removed person"', () => {
    // The view-model sees only the data: failed and offline with nothing read look like loading.
    const nothingRead: readonly ListedBalance[] | undefined = undefined;

    const head = techBalanceHead(nothingRead, MIKE);

    expect(head).toBeNull();
  });

  it("Given balances loaded with Mike's row at -$180.00, when Olivia opens Mike's balance, then the title is Mike and the card says \"Owes you\"", () => {
    const mikeRow = balance(MIKE, "Mike", -18000);
    const balances = [balance(DANI, null, -41650), mikeRow];

    const head = techBalanceHead(balances, MIKE);

    expect(head).toEqual({ name: "Mike", label: "Owes you", cents: -18000, row: mikeRow });
  });

  it("Given balances loaded with Dani's row (null name) at -$416.50, when Olivia opens Dani's balance, then the title is \"Removed person\"", () => {
    const daniRow = balance(DANI, null, -41650);
    const balances = [daniRow, balance(MIKE, "Mike", -18000)];

    const head = techBalanceHead(balances, DANI);

    expect(head).toEqual({
      name: "Removed person",
      label: "Owes you",
      cents: -41650,
      row: daniRow,
    });
  });

  it('Given balances loaded with no row for Mike, when Olivia opens Mike\'s balance, then there is no name, not "Removed person"', () => {
    const balances = [balance(DANI, null, -41650), balance(CARLOS, "Carlos", 6300)];

    const head = techBalanceHead(balances, MIKE);

    expect(head?.name).toBeNull();
    expect(JSON.stringify(head)).not.toContain("Removed person");
  });

  it('Given the business owes Carlos, when Olivia opens Carlos\'s balance, then the card says "You owe"', () => {
    expect(techBalanceHead([balance(CARLOS, "Carlos", 6300)], CARLOS)).toMatchObject({
      name: "Carlos",
      label: "You owe",
    });
  });

  it("Given balances loaded with no row for Mike, when Olivia opens Mike's balance, then the amount is $0 and Close week does not show", () => {
    const balances = [balance(CARLOS, "Carlos", 6300)];

    const head = techBalanceHead(balances, MIKE);

    expect(head).toEqual({ name: null, label: "All settled", cents: 0, row: null });
    expect(canCloseWeek(owner, head?.cents ?? 0)).toBe(false);
  });
});
