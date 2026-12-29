// Money in the new look (B913, design/v4/servlex-look): what is open now, or the way to look back.
import type { ListedBalance } from "@jovi/shared";
import { Segmented } from "@jovi/ui/web";
import { useState } from "react";
import { t } from "../../../i18n";
import type { MoneyView } from "../hooks/use-money";
import { LookBack } from "./LookBack";
import { SettleGroups } from "./SettleGroups";
import { SettlementHistory } from "./SettlementHistory";
import { ToSettleRow } from "./ToSettleRow";
import "../money.css";

type Tab = "settle" | "look_back";

export function NewMoneyBody({
  view,
  balances,
  timeZone,
}: {
  view: MoneyView;
  balances: ListedBalance[];
  timeZone: string;
}) {
  const [tab, setTab] = useState<Tab>("settle");
  const isLookingBack = view.canLookBack && tab === "look_back";
  return (
    <div className="money-page">
      {view.canLookBack ? (
        <Segmented<Tab>
          label={t("money.view")}
          options={[
            { value: "settle", label: t("money.settleUp") },
            { value: "look_back", label: t("money.lookBack.title") },
          ]}
          value={tab}
          onValueChange={setTab}
          className="money-tabs"
        />
      ) : null}
      {isLookingBack ? (
        <LookBack />
      ) : (
        <>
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
          <SettlementHistory
            history={view.history}
            balances={balances}
            timeZone={timeZone}
            selectedId={view.selected?.kind === "settlement" ? view.selected.settlementId : null}
            onSelect={view.onSelectSettlement}
            isNewLook
          />
        </>
      )}
    </div>
  );
}
