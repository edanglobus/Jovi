// Spec: agent-os/specs/2026-12-19-1100-removed-person-label (B283, Web money and reports): Dani
// was erased in Key Pro, so her balance, settlements and fix requests keep her tech id and the
// API answers her name as null.
import type { Balance, FixRequest, Settlement } from "@jovi/shared";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { wordsOn } from "../../../test/react-tree";
import { TechDrawer } from "./components/TechDrawer";
import { historyRows, moneyCards, techRows } from "./money";
import { askBlock, questionsTitle, rowName } from "./questions";
import { settleDialog } from "./settle";

const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const DANI = "0193b6a0-7c00-7000-8000-0000000000a1";
const MIKE = "0193b6a0-7c00-7000-8000-0000000000a2";
const ZONE = "America/Chicago";

const balance = (techId: string, techName: string | null, balanceCents: number): Balance => ({
  techId,
  techName,
  balanceCents,
});

const danisSettlement: Settlement = {
  id: "0193b6a0-7c00-7000-8000-000000000501",
  businessId: BUSINESS,
  techId: DANI,
  amountCents: -41650,
  entryCount: 9,
  closedAt: "2026-12-12T20:00:00.000Z",
  closedBy: "0193b6a0-7c00-7000-8000-0000000000a0",
};

const danisAsk: FixRequest = {
  id: "0193b6a0-7c00-7000-8000-000000000401",
  businessId: BUSINESS,
  jobId: "0193b6a0-7c00-7000-8000-0000000003a1",
  jobNumber: 1842,
  jobTypeName: "Drain cleaning",
  techId: DANI,
  techName: null,
  reason: "parts_missing",
  note: null,
  createdAt: "2026-12-09T18:00:00.000Z",
  answeredAt: null,
};

const drawer = (tech: Balance) =>
  wordsOn(
    renderToString(
      <TechDrawer
        tech={tech}
        lines={{
          entries: [],
          state: "ready",
          hasMore: false,
          onMore: () => undefined,
          onRetry: () => undefined,
        }}
        settle={{
          confirming: null,
          failed: null,
          sending: false,
          note: null,
          open: () => undefined,
          cancel: () => undefined,
          confirm: () => undefined,
          reset: () => undefined,
        }}
        timeZone={ZONE}
        canSettle
        canSend
        onClose={() => undefined}
      />,
    ),
  );

describe("Removed person on web money", () => {
  it("Given Dani's balance with a null name, when Olivia opens Money, then the cards, Dani's row, her drawer, her settlement history and the settle words name \"Removed person\"", () => {
    const owesUs = [balance(DANI, null, -41650), balance(MIKE, "Mike", 6300)];
    const dani = balance(DANI, null, -41650);

    const cards = moneyCards(owesUs);
    const rows = techRows(owesUs, [danisSettlement], ZONE);
    const history = historyRows([danisSettlement], owesUs, ZONE);
    const words = settleDialog(dani);
    const drawerWords = drawer(dani);

    expect(cards.owedToYou.detail).toBe("From Removed person");
    expect(cards.owedToYou.amount).toBe("$416.50");
    expect(rows.find((row) => row.techId === DANI)).toMatchObject({
      name: "Removed person",
      balance: "+$416.50",
    });
    expect(history[0]?.name).toBe("Removed person");
    expect(words.body).toContain("Removed person");
    expect(words.body).not.toContain("Former tech");
    expect(drawerWords).toContain("Removed person");
    expect(drawerWords).toContain("Removed person owes you");
  });

  it('Given an open fix request of Dani with a null name, when Olivia reads the questions line and drawer, then they name "Removed person"', () => {
    const [danisRow] = techRows([balance(DANI, null, -41650)], [], ZONE);

    const line = rowName(danisRow?.name ?? "", true);
    const title = questionsTitle([danisAsk]);
    const block = askBlock(danisAsk, ZONE);

    expect(line).toBe("Removed person (disputed)");
    expect(title.title).toBe("Question from Removed person");
    expect(block.name).toBe("Removed person");
  });
});
