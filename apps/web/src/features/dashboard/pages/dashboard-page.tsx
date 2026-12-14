import type { Balance, Board, Cents } from "@jovi/shared";
import { formatMoney } from "@jovi/shared";
import { t } from "../../../i18n";
import {
  EmptyState,
  ErrorState,
  LoadingState,
  OfflineBanner,
  PageHeader,
  type PageState,
} from "../../ui";
import { NeedsAttention } from "../components/NeedsAttention";
import { StatCard } from "../components/StatCard";
import { TeamJobsTable } from "../components/TeamJobsTable";
import {
  businessDayText,
  dashboardStats,
  elapsedText,
  needsAttention,
  teamJobs,
} from "../dashboard";
import { useDashboard } from "../hooks/use-dashboard";

function DashboardBody({
  board,
  balances,
  now,
}: {
  board: Board;
  balances: Balance[] | null;
  now: Date;
}) {
  const stats = dashboardStats(board, balances);
  const { jobs, unassigned, cash } = stats;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-xl)" }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-lg)" }}>
        <StatCard label={t("dashboard.revenue")} value={formatMoney(stats.revenueCents)} />
        <StatCard
          label={t("dashboard.jobs")}
          value={String(jobs.total)}
          line={t("dashboard.jobsLine", jobs)}
        />
        <StatCard
          label={t("dashboard.unassigned")}
          value={String(unassigned.count)}
          line={
            unassigned.oldestSince
              ? t("dashboard.oldest", { time: elapsedText(unassigned.oldestSince, now) })
              : undefined
          }
        />
        {cash ? (
          <StatCard
            label={t("dashboard.cash")}
            value={formatMoney(cash.cents as Cents)}
            line={cash.techs > 0 ? t("dashboard.cashFrom", { count: cash.techs }) : undefined}
          />
        ) : null}
      </div>
      <NeedsAttention jobs={needsAttention(board)} now={now} />
      <TeamJobsTable board={board} jobs={teamJobs(board)} now={now} />
    </div>
  );
}

/** The dashboard without hooks (data and state come in), so it renders in node tests. */
export function DashboardPanel({
  board,
  balances,
  state,
  now,
  onRetry,
}: {
  board: Board | undefined;
  balances: Balance[] | null;
  state: PageState;
  now: Date;
  onRetry: () => void;
}) {
  const header = (
    <PageHeader
      title={t("dashboard.title")}
      subtitle={board ? businessDayText(board) : undefined}
    />
  );
  if (state === "loading") {
    return (
      <>
        {header}
        <LoadingState />
      </>
    );
  }
  if (state === "error" || (state !== "offline" && !board)) {
    return (
      <>
        {header}
        <ErrorState title={t("dashboard.error")} onRetry={onRetry} />
      </>
    );
  }
  if (state === "empty") {
    return (
      <>
        {header}
        <EmptyState icon="calendar" title={t("dashboard.empty")} body={t("dashboard.emptyBody")} />
      </>
    );
  }
  return (
    <>
      {header}
      {state === "offline" ? <OfflineBanner onRetry={onRetry} /> : null}
      {board ? <DashboardBody board={board} balances={balances} now={now} /> : null}
    </>
  );
}

/** `/`: today's board for the owner (F7, design web 01). */
export function DashboardPage() {
  const { board, balances, state, retry } = useDashboard();
  return (
    <DashboardPanel
      board={board}
      balances={balances}
      state={state}
      now={new Date()}
      onRetry={retry}
    />
  );
}
