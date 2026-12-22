import type { Balance } from "@jovi/shared";
import { StatStrip } from "@jovi/ui/web";
import { t } from "../../../i18n";
import { type MoneyCard, moneyCards } from "../money";

const item = (label: string, { amount, detail }: MoneyCard) => ({
  label,
  value: amount,
  ...(detail !== null && { line: detail }),
});

/** Techs owe you and You owe, with who is on each side. */
export function OwesStrip({ balances }: { balances: Balance[] }) {
  const { owedToYou, youOwe } = moneyCards(balances);
  return (
    <StatStrip items={[item(t("money.owedToYou"), owedToYou), item(t("money.youOwe"), youOwe)]} />
  );
}
