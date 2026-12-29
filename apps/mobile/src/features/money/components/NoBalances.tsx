// The Settle up card before any tech has a balance (design/v4/empty-states/phone-money.png, B561):
// what will show here, and the shape of the rows to come.
import { EmptyRow, GroupCard, OutlineRows } from "@jovi/ui";
import { t } from "../../../i18n";
import { useIsNewLook } from "../../appearance";
import { ThingCard } from "../../brand";

export function NoBalances() {
  if (useIsNewLook()) {
    return (
      <ThingCard thing="money" title={t("money.owner.empty")} body={t("money.owner.emptyBody")} />
    );
  }
  return (
    <GroupCard title={t("money.owner.settleUp")}>
      <EmptyRow icon="wallet" title={t("money.owner.empty")} body={t("money.owner.emptyBody")} />
      <OutlineRows avatar rows={2} />
    </GroupCard>
  );
}
