import type { Balance } from "@jovi/shared";
import { t } from "../../../i18n";
import { StatCard } from "../../ui";
import { moneyCards } from "../money";

/** Owed to you and You owe (design Balances and settlements), with who is on each side. */
export function MoneyCards({ balances }: { balances: Balance[] }) {
  const cards = moneyCards(balances);
  return (
    <div
      style={{
        display: "flex",
        flexWrap: "wrap",
        gap: "var(--space-lg)",
        marginBlockEnd: "var(--space-xl)",
      }}
    >
      <StatCard
        label={t("money.owedToYou")}
        value={cards.owedToYou.amount}
        line={cards.owedToYou.detail ?? undefined}
      />
      <StatCard
        label={t("money.youOwe")}
        value={cards.youOwe.amount}
        line={cards.youOwe.detail ?? undefined}
      />
    </div>
  );
}
