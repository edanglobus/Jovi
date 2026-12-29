// Money in the new look (B913, design/v4/servlex-look): what is open now, or the way to look back.
import type { ListedBalance } from "@jovi/shared";
import { Segmented } from "@jovi/ui/web";
import { t } from "../../../i18n";
import type { MoneyView } from "../hooks/use-money";
import { LookBack } from "./LookBack";
import { SettleGroups } from "./SettleGroups";
import { SettlementHistory } from "./SettlementHistory";
import { ToSettleRow } from "./ToSettleRow";
import "../money.css";

export type MoneyTab = "settle" | "look_back";

/** What is open now, or the way to look back; a part of the page's top (B952). */
export function MoneyTabs({ tab, onTab }: { tab: MoneyTab; onTab: (tab: MoneyTab) => void }) {
  return (
    <Segmented<MoneyTab>
      label={t("money.view")}
      options={[
        { value: "settle", label: t("money.settleUp") },
        { value: "look_back", label: t("money.lookBack.title") },
      ]}
      value={tab}
      onValueChange={onTab}
      className="money-tabs"
    />
  );
}

export function NewMoneyBody({
  view,
  balances,
  timeZone,
  isLookingBack,
}: {
  view: MoneyView;
  balances: ListedBalance[];
  timeZone: string;
  isLookingBack: boolean;
}) {
  return (
    <div className="money-page">
      {isLookingBack ? (
        <LookBack />
      ) : (
        <div className="money-open">
          <div className="money-now">
            <SettleGroups
              balances={balances}
              disputed={view.disputed}
              selectedId={view.selected?.kind === "tech" ? view.selected.techId : null}
              canSettle={view.canSettle}
              canSend={view.canSend}
              onSelect={view.onSelectTech}
              onSettleUp={view.onSettleUp}
            />
            <ToSettleRow list={view.toSettle} />
          </div>
          <div className="money-past">
            <SettlementHistory
              history={view.history}
              balances={balances}
              timeZone={timeZone}
              selectedId={view.selected?.kind === "settlement" ? view.selected.settlementId : null}
              onSelect={view.onSelectSettlement}
              isNewLook
            />
          </div>
        </div>
      )}
    </div>
  );
}
