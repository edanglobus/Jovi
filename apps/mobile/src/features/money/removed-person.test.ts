// Spec: agent-os/specs/2026-12-19-1100-removed-person-label (B283, Phone money): Dani was erased
// in Key Pro, so her balance keeps her tech id and the API answers her name as null.
import type { ListedBalance } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { personName } from "../../i18n";
import { balanceRows, balancesTotal, techBalanceLabel } from "./owner-balances";
import { settleDialog } from "./settle";

const DANI = "0193b6a0-7c00-7000-8000-0000000000a1";
const MIKE = "0193b6a0-7c00-7000-8000-0000000000a2";

const balance = (techId: string, techName: string | null, balanceCents: number): ListedBalance => ({
  techId,
  techName,
  balanceCents,
  jobs: 1,
  settledAt: null,
});

describe("Removed person on phone money", () => {
  it('Given Dani\'s balance with a null name, when Olivia opens the Money tab, then Dani\'s row and the "You owe" / "Techs owe you" card words name "Removed person"', () => {
    const owesDani = [balance(DANI, null, 6300), balance(MIKE, "Mike", -18000)];

    const rows = balanceRows(owesDani);
    const card = balancesTotal(owesDani);

    expect(rows.find((row) => row.techId === DANI)?.name).toBe("Removed person");
    expect(rows.find((row) => row.techId === DANI)?.amount).toBe("$63.00");
    expect(card.youOwe).toBe("You owe Removed person $63.00");
    expect(card.owedToYou).toBe("$180.00");
  });

  it("Given Dani's balance with a null name, when Olivia opens Dani's balance and Close week, then the title and confirm words name \"Removed person\"", () => {
    const dani = balance(DANI, null, -41650);

    const title = techBalanceLabel(dani.balanceCents, personName(dani.techName));
    const dialog = settleDialog(dani);

    expect(title).toBe("Removed person owes you");
    expect(dialog.title).toBe("Mark $416.50 as received?");
    expect(dialog.body).toContain("Removed person");
    expect(dialog.body).not.toContain("Former tech");
  });
});
