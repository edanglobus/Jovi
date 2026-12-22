// `/money`: who owes whom now, each tech's open lines, Close week and the settlement history
// (design reports-and-payroll Balances and settlements). The API decides every number.
import { useNavigate, useRouter, useSearch } from "@tanstack/react-router";
import { personName, t } from "../../../i18n";
import { Banner, EmptyState, ErrorState, LoadingState, OfflineBanner, PageHeader } from "../../ui";
import { BalancesTable } from "../components/BalancesTable";
import { MoneyCards } from "../components/MoneyCards";
import { QuestionsDrawer } from "../components/QuestionsDrawer";
import { QuestionsLine } from "../components/QuestionsLine";
import { SettlementDrawer } from "../components/SettlementDrawer";
import { SettlementHistory } from "../components/SettlementHistory";
import { SettleUpMenu } from "../components/SettleUpMenu";
import { TechDrawer } from "../components/TechDrawer";
import { type MoneyView, useMoney } from "../hooks/use-money";
import { moneySearch } from "../url";

/** The offline or "Couldn't refresh" banner above held balances; nothing otherwise. */
function StateBanner({ view }: { view: MoneyView }) {
  if (view.state === "offline") return <OfflineBanner onRetry={view.onRetry} />;
  if (view.state !== "stale") return null;
  return (
    <Banner
      type="warning"
      title={t("money.stale")}
      body={t("money.staleBody")}
      action={{ label: t("ui.error.retry"), onPress: view.onRetry }}
    />
  );
}

/** What shows under the header for each state. */
function Body({ view }: { view: MoneyView }) {
  const { state, balances, timeZone } = view;
  if (state === "loading") return <LoadingState label={t("money.loading")} />;
  if (state === "error" || (state !== "offline" && !balances)) {
    return <ErrorState title={t("money.error")} onRetry={view.onRetry} />;
  }
  if (state === "empty") {
    return <EmptyState icon="wallet" title={t("money.empty")} body={t("money.emptyBody")} />;
  }
  // No zone yet: nothing with a date shows in the wrong zone.
  if (!balances || timeZone === null) return <StateBanner view={view} />;
  return (
    <>
      <StateBanner view={view} />
      <MoneyCards balances={balances} />
      <BalancesTable
        balances={balances}
        settlements={view.history.settlements}
        timeZone={timeZone}
        disputed={view.disputed}
        selectedId={view.selected?.kind === "tech" ? view.selected.techId : null}
        onSelect={view.onSelectTech}
      />
      <SettlementHistory
        history={view.history}
        balances={balances}
        timeZone={timeZone}
        onSelect={view.onSelectSettlement}
      />
    </>
  );
}

/** The open drawer: a tech's, an old settlement's or the questions. Only one. */
function Drawers({ view }: { view: MoneyView }) {
  const { selected, balances } = view;
  if (!selected || !balances) return null;
  if (selected.kind === "questions") {
    return (
      <QuestionsDrawer
        questions={view.questions}
        accept={view.accept}
        timeZone={view.timeZone}
        onClose={view.onCloseDrawer}
      />
    );
  }
  if (selected.kind === "tech") {
    return (
      <TechDrawer
        tech={balances.find((one) => one.techId === selected.techId)}
        lines={view.lines}
        settle={view.settle}
        timeZone={view.timeZone}
        canSettle={view.canSettle}
        canSend={view.canSend}
        onClose={view.onCloseDrawer}
      />
    );
  }
  const settlement =
    view.history.settlements.find((one) => one.id === selected.settlementId) ??
    view.settlement.data?.settlement;
  const tech = balances.find((one) => one.techId === settlement?.techId);
  return (
    <SettlementDrawer
      settlement={settlement}
      name={personName(tech?.techName)}
      view={view.settlement}
      timeZone={view.timeZone}
      onClose={view.onCloseDrawer}
    />
  );
}

/** The page without the data hook, so it renders from any view. */
export function MoneyPanel({ view }: { view: MoneyView }) {
  const { balances, state } = view;
  const settleUp =
    view.canSettle && balances?.some((one) => one.balanceCents !== 0) && state !== "loading" ? (
      <SettleUpMenu
        balances={balances}
        open={view.menuOpen}
        on={view.canSend}
        onOpen={view.onMenu}
        onPick={view.onSettleUp}
      />
    ) : undefined;
  return (
    <>
      <PageHeader title={t("money.title")} subtitle={t("money.subtitle")} actions={settleUp} />
      {state === "no_access" ? (
        <EmptyState icon="user" title={t("money.noAccess")} body={t("money.noAccessBody")} />
      ) : (
        <>
          {view.balances ? (
            <QuestionsLine
              count={view.questions.asks?.length ?? 0}
              more={view.questions.hasMore}
              onPress={view.onOpenQuestions}
            />
          ) : null}
          <Body view={view} />
          <Drawers view={view} />
        </>
      )}
    </>
  );
}

/** Under the router: the URL may open a drawer (B346), read again here as a test route has no
 * validateSearch. */
function RoutedMoney() {
  const search = moneySearch(useSearch({ strict: false }) as Record<string, unknown>);
  const navigate = useNavigate();
  const onDrop = () => void navigate({ to: "/money", search: {}, replace: true });
  return <MoneyPanel view={useMoney({ search, onDrop })} />;
}

function PlainMoney() {
  return <MoneyPanel view={useMoney()} />;
}

/** `/money`: balances, open lines, Close week and old settlements (F5, F12). Outside a router
 * (page tests) there is no URL. */
export function MoneyPage() {
  return useRouter({ warn: false }) ? <RoutedMoney /> : <PlainMoney />;
}
