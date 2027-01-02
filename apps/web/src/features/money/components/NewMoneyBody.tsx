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
import { aloneBar, moneyBar, openFirst } from "../money-look";
import { PaidGroup } from "./PaidGroup";
import { SettleGroups } from "./SettleGroups";
import { SettlementHistory } from "./SettlementHistory";
import { UnpaidGroup } from "./UnpaidGroup";
import "../money.css";

export type MoneyTab = "settle" | "look_back";

/** What is open now, or the way to look back; a part of the page's top (B952). */
export function MoneyTabs({
  tab,
  isAlone,
  onTab,
}: {
  tab: MoneyTab;
  /** Nobody to settle with. */
  isAlone: boolean;
  onTab: (tab: MoneyTab) => void;
}) {
  return (
    <Segmented<MoneyTab>
      label={t("money.view")}
      options={[
        { value: "settle", label: t(isAlone ? "moneyAlone.tab" : "money.settleUp") },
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
  const Open = body.view.isAlone ? AloneMoney : OpenMoney;
  return (
    <div className="money-page">
      {isLookingBack ? (
        <Suspense fallback={<LoadingState label={t("insights.loading")} />}>
          <MonthsBack />
        </Suspense>
      ) : (
        <Open {...body} />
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

/** An owner who works alone (B1018, picture 66): who didn't pay, and who did. */
function AloneMoney({ view, timeZone }: BodyProps) {
  const { toSettle, paid } = view;
  // Only when both are read: an empty page is never a guess.
  const isEmpty = toSettle?.groups.length === 0 && paid.data?.lately.length === 0;
  return (
    <>
      <DayCard {...aloneBar(toSettle, paid.data, { timeZone, now: new Date() })} />
      {isEmpty ? (
        <EmptyState
          title={t("moneyAlone.empty")}
          body={t("moneyAlone.emptyBody")}
          object={objects.money}
        />
      ) : null}
      <UnpaidGroup
        key={view.businessId}
        businessId={view.businessId ?? ""}
        list={toSettle}
        timeZone={timeZone}
        canSend={view.canSend}
      />
      <PaidGroup paid={paid} timeZone={timeZone} />
    </>
  );
}
