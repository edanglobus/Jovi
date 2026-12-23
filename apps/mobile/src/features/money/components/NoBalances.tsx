// The Settle up card before any tech has a balance (design/v4/empty-states/phone-money.png, B561):
// what will show here, and the shape of the rows to come.
import { EmptyRow, GroupCard, OutlineRows } from "@jovi/ui";
import { t } from "../../../i18n";

export function NoBalances() {
  return (
    <GroupCard title={t("money.owner.settleUp")}>
      <EmptyRow icon="wallet" title={t("money.owner.empty")} body={t("money.owner.emptyBody")} />
      <OutlineRows avatar rows={2} />
    </GroupCard>
  );
}
