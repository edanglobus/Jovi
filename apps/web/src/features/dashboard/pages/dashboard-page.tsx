import type { Board } from "@jovi/shared";
import { StatStrip } from "@jovi/ui/web";
import { t } from "../../../i18n";
import { AssignJob } from "../../calendar";
import {
  Banner,
  EmptyState,
  ErrorState,
  LoadingState,
  OfflineBanner,
  PageHeader,
  useNow,
  useOpenNewJob,
} from "../../ui";
import { NeedsYou } from "../components/NeedsYou";
import { Schedule } from "../components/Schedule";
import { YourTechs } from "../components/YourTechs";
import { bannerState } from "../dashboard";
import { useAssigning } from "../hooks/use-assigning";
import { type DashboardData, useDashboard } from "../hooks/use-dashboard";
import { dayStats, greeting, jobDay, subtitle } from "../today";

/** The day in one line, Needs you by Your techs, then the schedule. */
function TodayBody({ board, data, now }: { board: Board; data: DashboardData; now: Date }) {
  const assigning = useAssigning(data.businessId, data.can.assign);
  const { job } = assigning;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-xxl)" }}>
      <StatStrip items={dayStats(board)} />
      <div
        style={{
          display: "grid",
          // Side by side while each has 320 px, else one under the other.
          gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 320px), 1fr))",
          alignItems: "start",
          gap: "var(--space-xl)",
        }}
      >
        <NeedsYou
          board={board}
          now={now}
          can={data.can}
          onAssign={(item) => assigning.onOpen(item.job)}
        />
        <YourTechs board={board} />
      </div>
      <Schedule board={board} schedule={data.schedule} onRetry={data.retrySchedule} />
      {job ? (
        <AssignJob
          key={job.id}
          jobId={job.id}
          day={jobDay(job, board.timeZone)}
          title={job.jobType.name}
          now={now}
          onClose={() => assigning.onClose(job.id)}
          onChanged={assigning.onChanged}
        />
      ) : null}
    </div>
  );
}

/** What shows when there is no board to show. */
function NoBoard({ data }: { data: DashboardData }) {
  if (data.state === "loading") return <LoadingState />;
  if (data.state === "no_access") {
    return (
      <EmptyState icon="user" title={t("dashboard.noAccess")} body={t("dashboard.noAccessBody")} />
    );
  }
  if (data.state === "offline") return <OfflineBanner onRetry={data.retry} />;
  return <ErrorState title={t("dashboard.error")} onRetry={data.retry} />;
}

/** The offline or "Couldn't refresh" banner above a held board; nothing otherwise. */
function StateBanner({ data }: { data: DashboardData }) {
  // The new owner home shows no schedule, so a failed one is not said there.
  const state = data.newOwner ? data.state : bannerState(data.state, data.schedule);
  if (state === "offline") return <OfflineBanner onRetry={data.retry} />;
  if (state !== "stale") return null;
  return (
    <Banner
      type="warning"
      title={t("dashboard.stale")}
      body={t("dashboard.staleBody")}
      action={{ label: t("ui.error.retry"), onPress: data.retry }}
    />
  );
}

/** `/`: the owner's Today (F7, design v4 web-today). */
export function DashboardPage() {
  const data = useDashboard();
  const now = useNow();
  const openNewJob = useOpenNewJob();
  // After a 403 or 404 the held board must not show.
  const board = data.state === "error" || data.state === "no_access" ? undefined : data.board;
  if (!board) {
    return (
      <>
        <PageHeader title={t("dashboard.title")} />
        <NoBoard data={data} />
      </>
    );
  }
  return (
    <>
      <PageHeader title={greeting(now, board.timeZone)} subtitle={subtitle(board)} />
      <StateBanner data={data} />
      {data.newOwner && openNewJob ? (
        <EmptyState
          title={t("dashboard.newOwner")}
          body={t("dashboard.newOwnerBody")}
          action={{ label: t("dashboard.createFirstJob"), onPress: openNewJob }}
        />
      ) : (
        <TodayBody board={board} data={data} now={now} />
      )}
    </>
  );
}
