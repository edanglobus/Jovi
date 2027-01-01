// Money in the new look (B913, B958, design/v4/servlex-look picture 12): the blue bar, the techs and who didn't pay,
// beside them what is settled; or the way to look back.
import type { ListedBalance } from "@jovi/shared";
import { DayCard, EmptyState, Segmented } from "@jovi/ui/web";
import { Suspense } from "react";
import { t } from "../../../i18n";
import { useUserId } from "../../auth";
import { objects } from "../../brand";
import { MonthsBack } from "../../insights";
import { LoadingState } from "../../ui";
import type { MoneyView } from "../hooks/use-money";
import { useSettleDay } from "../hooks/use-settle-day";
import { moneyBar, openFirst } from "../money-look";
import { SettleGroups } from "./SettleGroups";
import { SettlementHistory } from "./SettlementHistory";
import { UnpaidGroup } from "./UnpaidGroup";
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

type BodyProps = { view: MoneyView; balances: ListedBalance[]; timeZone: string };

export function NewMoneyBody({ isLookingBack, ...body }: BodyProps & { isLookingBack: boolean }) {
  return (
    <div className="money-page">
      {isLookingBack ? (
        <Suspense fallback={<LoadingState label={t("insights.loading")} />}>
          <MonthsBack />
        </Suspense>
      ) : (
        <OpenMoney {...body} />
      )}
    </div>
  );
}

/** No techs and nobody who owes: what will come here. */
const isBlank = ({ view: { toSettle }, balances }: BodyProps, me: string | null) =>
  openFirst(balances, me).length === 0 && !toSettle?.groups.length;

function OpenMoney(body: BodyProps) {
  const { view, balances, timeZone } = body;
  const me = useUserId();
  const weekday = useSettleDay(view.businessId ?? "");
  return (
    <>
      <DayCard {...moneyBar(balances, view.toSettle, weekday)} />
      <div className="money-open">
        <div className="money-now">
          {isBlank(body, me) ? (
            <EmptyState
              title={t("money.empty")}
              body={t("money.emptyBody")}
              object={objects.money}
            />
          ) : null}
          <SettleGroups
            balances={balances}
            list={view.toSettle}
            timeZone={timeZone}
            disputed={view.disputed}
            selectedId={view.selected?.kind === "tech" ? view.selected.techId : null}
            canSettle={view.canSettle}
            canSend={view.canSend}
            onSelect={view.onSelectTech}
            onSettleUp={view.onSettleUp}
          />
          <UnpaidGroup
            key={view.businessId}
            businessId={view.businessId ?? ""}
            list={view.toSettle}
            timeZone={timeZone}
            canSend={view.canSend}
          />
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
    </>
  );
}
