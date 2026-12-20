import type { Balance, Board, Cents } from "@jovi/shared";
import { formatMoney } from "@jovi/shared";
import { t } from "../../../i18n";
import {
  Banner,
  EmptyState,
  ErrorState,
  LoadingState,
  OfflineBanner,
  PageHeader,
  StatCard,
  useNow,
  useOpenNewJob,
} from "../../ui";
import { NeedsAttention } from "../components/NeedsAttention";
import { TeamJobsTable } from "../components/TeamJobsTable";
import {
  businessDayText,
  type DashboardState,
  dashboardStats,
  elapsedText,
  needsAttention,
  teamJobs,
} from "../dashboard";
import { useDashboard } from "../hooks/use-dashboard";

function DashboardBody({
  board,
  balances,
  cashFailed,
  now,
}: {
  board: Board;
  balances: Balance[] | null;
  cashFailed: boolean;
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
        {!cash && cashFailed ? (
          <StatCard label={t("dashboard.cash")} value="—" line={t("dashboard.cashFailed")} />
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
  cashFailed = false,
  state,
  now,
  onRetry,
  newOwner = false,
  onCreateJob,
}: {
  board: Board | undefined;
  balances: Balance[] | null;
  /** Balances asked but failed: the cash card shows "Couldn't load" (not hidden). */
  cashFailed?: boolean;
  state: DashboardState;
  now: Date;
  onRetry: () => void;
  /** Empty board and no job at all (B286): one action, the first job. */
  newOwner?: boolean;
  /** Opens the New job drawer; none outside the shell, so no new owner card. */
  onCreateJob?: () => void;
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
  if (state === "no_access") {
    return (
      <>
        {header}
        <EmptyState
          icon="user"
          title={t("dashboard.noAccess")}
          body={t("dashboard.noAccessBody")}
        />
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
  if (state === "empty" && newOwner && onCreateJob) {
    return (
      <>
        {header}
        <EmptyState
          title={t("dashboard.newOwner")}
          body={t("dashboard.newOwnerBody")}
          action={{ label: t("dashboard.createFirstJob"), onPress: onCreateJob }}
        />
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
      {state === "stale" ? (
        <Banner
          type="warning"
          title={t("dashboard.stale")}
          body={t("dashboard.staleBody")}
          action={{ label: t("ui.error.retry"), onPress: onRetry }}
        />
      ) : null}
      {board ? (
        <DashboardBody board={board} balances={balances} cashFailed={cashFailed} now={now} />
      ) : null}
    </>
  );
}

/** `/`: today's board for the owner (F7, design web 01). */
export function DashboardPage() {
  const { board, balances, cashFailed, state, newOwner, retry } = useDashboard();
  const now = useNow();
  const openNewJob = useOpenNewJob();
  return (
    <DashboardPanel
      board={board}
      balances={balances}
      cashFailed={cashFailed}
      state={state}
      now={now}
      onRetry={retry}
      newOwner={newOwner}
      onCreateJob={openNewJob ?? undefined}
    />
  );
}
