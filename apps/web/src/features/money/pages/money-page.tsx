// `/money`: who owes whom now, each tech's open lines, Settle up and the settlement history
// (v4 B347, `StatStrip`, `DataTable`, `GroupCard`). The API decides every number.
import { DRAWER_ROOM } from "@jovi/ui/web";
import { useNavigate, useRouter, useSearch } from "@tanstack/react-router";
import { type ReactElement, useState } from "react";
import { personName, t } from "../../../i18n";
import { useIsNewLook } from "../../new-look";
import { Banner, EmptyState, ErrorState, LoadingState, OfflineBanner, PageHeader } from "../../ui";
import { LookBack } from "../components/LookBack";
import { type MoneyTab, MoneyTabs, NewMoneyBody } from "../components/NewMoneyBody";
import { OwesStrip } from "../components/OwesStrip";
import { QuestionsDrawer } from "../components/QuestionsDrawer";
import { QuestionsLine } from "../components/QuestionsLine";
import { SettlementDrawer } from "../components/SettlementDrawer";
import { SettlementHistory } from "../components/SettlementHistory";
import { SettlePanel } from "../components/SettlePanel";
import { SettleUpTable } from "../components/SettleUpTable";
import { TechDrawer } from "../components/TechDrawer";
import { ToSettleRow } from "../components/ToSettleRow";
import { type MoneyView, useMoney } from "../hooks/use-money";
import { techLabel } from "../money";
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

/** A Confirm that failed after its step was closed. `useMoney` clears it at $0.00. */
function MissedSettleUp({ view }: { view: MoneyView }) {
  const { missed } = view.settle;
  const tech = view.balances?.find((one) => one.techId === missed?.techId);
  if (!tech) return null;
  return (
    <Banner
      type="error"
      title={t(missed?.unsure ? "money.settle.unsure" : "money.settle.failed")}
      body={techLabel(tech.balanceCents, personName(tech.techName))}
      action={
        view.canSettle && view.canSend
          ? { label: t("money.settleUp"), onPress: () => view.onSettleUp(tech.techId) }
          : undefined
      }
    />
  );
}

/** What shows under the header for each state. */
function Body({
  view,
  isPanelOpen,
  isLookingBack,
}: {
  view: MoneyView;
  isPanelOpen: boolean;
  isLookingBack: boolean;
}) {
  const isNewLook = useIsNewLook();
  const { state, balances, timeZone } = view;
  if (state === "loading") return <LoadingState label={t("money.loading")} />;
  if (state === "error" || (state !== "offline" && !balances)) {
    return <ErrorState isPage title={t("money.error")} onRetry={view.onRetry} />;
  }
  // No zone yet: nothing with a date shows in the wrong zone.
  if (!balances || timeZone === null) return <StateBanner view={view} />;
  if (isNewLook) {
    return (
      <>
        <StateBanner view={view} />
        <MissedSettleUp view={view} />
        <NewMoneyBody
          view={view}
          balances={balances}
          timeZone={timeZone}
          isLookingBack={isLookingBack}
        />
      </>
    );
  }
  return (
    <>
      <StateBanner view={view} />
      <MissedSettleUp view={view} />
      <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-xxl)" }}>
        <OwesStrip balances={balances} />
        <ToSettleRow list={view.toSettle} />
        <SettleUpTable
          balances={balances}
          settlements={view.history.settlements}
          timeZone={timeZone}
          disputed={view.disputed}
          selectedId={view.selected?.kind === "tech" ? view.selected.techId : null}
          isPanelOpen={isPanelOpen}
          canSettle={view.canSettle}
          canSend={view.canSend}
          onSelect={view.onSelectTech}
          onSettleUp={view.onSettleUp}
        />
        {view.canLookBack ? <LookBack /> : null}
        <SettlementHistory
          history={view.history}
          balances={balances}
          timeZone={timeZone}
          selectedId={view.selected?.kind === "settlement" ? view.selected.settlementId : null}
          onSelect={view.onSelectSettlement}
        />
      </div>
    </>
  );
}

/** The open panel: a tech's, an old settlement's or the questions. Only one; null shows none. */
function openPanel(view: MoneyView, isNewLook: boolean): ReactElement | null {
  const { selected, balances, timeZone, state } = view;
  if (state === "no_access" || !selected || !balances) return null;
  const place = { onClose: view.onCloseDrawer, returnTo: view.returnTo };
  if (selected.kind === "questions") {
    return (
      <QuestionsDrawer
        questions={view.questions}
        accept={view.accept}
        timeZone={timeZone}
        {...place}
      />
    );
  }
  if (timeZone === null) return null;
  if (selected.kind === "tech") {
    const tech = balances.find((one) => one.techId === selected.techId);
    if (!tech) return null;
    const panel = {
      tech,
      lines: view.lines,
      settle: view.settle,
      timeZone,
      canSettle: view.canSettle,
      canSend: view.canSend,
      ...place,
    };
    return isNewLook ? <SettlePanel {...panel} /> : <TechDrawer {...panel} />;
  }
  const settlement =
    view.history.settlements.find((one) => one.id === selected.settlementId) ??
    view.settlement.data?.settlement;
  if (!settlement) return null;
  const tech = balances.find((one) => one.techId === settlement.techId);
  return (
    <SettlementDrawer
      settlement={settlement}
      name={personName(tech?.techName)}
      view={view.settlement}
      timeZone={timeZone}
      {...place}
    />
  );
}

/** The balances are on the page, not a loader or an error in their place. */
const isShown = ({ state, balances, timeZone }: MoneyView) =>
  state !== "loading" &&
  state !== "error" &&
  state !== "no_access" &&
  Boolean(balances) &&
  timeZone !== null;

/** The page without the data hook, so it renders from any view. */
export function MoneyPanel({ view }: { view: MoneyView }) {
  const isNewLook = useIsNewLook();
  const panel = openPanel(view, isNewLook);
  const [tab, setTab] = useState<MoneyTab>("settle");
  const isAlone = isNewLook && view.isAlone;
  const hasTabs = isNewLook && view.canLookBack && isShown(view);
  return (
    <>
      {/* Its own layer, so nothing here is over an open panel, which keeps its room free. */}
      <div className={panel ? DRAWER_ROOM : undefined} style={{ isolation: "isolate" }}>
        <PageHeader
          title={t("money.title")}
          subtitle={t(isAlone ? "money.subtitleAlone" : "money.subtitle")}
          tools={hasTabs ? <MoneyTabs tab={tab} isAlone={isAlone} onTab={setTab} /> : null}
        />
        {view.state === "no_access" ? (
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
            <Body
              view={view}
              isPanelOpen={panel !== null}
              isLookingBack={hasTabs && tab === "look_back"}
            />
          </>
        )}
      </div>
      {panel}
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

/** `/money`: balances, open lines, Settle up and old settlements (F5, F12). Outside a router
 * (page tests) there is no URL. */
export function MoneyPage() {
  return useRouter({ warn: false }) ? <RoutedMoney /> : <PlainMoney />;
}
