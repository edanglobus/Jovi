import type { Board } from "@jovi/shared";
import { Button, Card, StatStrip, EmptyState as WebEmptyState } from "@jovi/ui/web";
import { useQuery } from "@tanstack/react-query";
import { t } from "../../../i18n";
import { useBusinesses } from "../../auth";
import { AssignJob } from "../../calendar";
import {
  Banner,
  EmptyState,
  ErrorState,
  LoadingState,
  myLoginQuery,
  OfflineBanner,
  PageHeader,
  useNow,
  useOpenNewJob,
} from "../../ui";
import { GetStartedCard } from "../components/GetStartedCard";
import { NeedsYou } from "../components/NeedsYou";
import { Schedule } from "../components/Schedule";
import { YourTechs } from "../components/YourTechs";
import { bannerState } from "../dashboard";
import { stepOpens } from "../get-started";
import { useAssigning } from "../hooks/use-assigning";
import { type DashboardData, useDashboard } from "../hooks/use-dashboard";
import { useGetStarted } from "../hooks/use-get-started";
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

/** The day; for a new owner (`onNewJob`) one of the two empty homes instead. */
function DayBody({
  board,
  data,
  now,
  setUp,
  onNewJob,
}: {
  board: Board;
  data: DashboardData;
  now: Date;
  /** The Get started card shows. */
  setUp: boolean;
  onNewJob: (() => void) | null;
}) {
  if (!onNewJob) return <TodayBody board={board} data={data} now={now} />;
  if (setUp) return <NothingToday onNewJob={onNewJob} />;
  return (
    <EmptyState
      title={t("dashboard.newOwner")}
      body={t("dashboard.newOwnerBody")}
      action={{ label: t("dashboard.createFirstJob"), onPress: onNewJob }}
    />
  );
}

/** Under the Get started card while there is no job at all (B330). */
function NothingToday({ onNewJob }: { onNewJob: () => void }) {
  return (
    <Card style={{ borderRadius: "var(--radius-sheet)" }}>
      <WebEmptyState
        icon="calendar"
        title={t("dashboard.nothingToday")}
        body={t("dashboard.nothingTodayBody")}
      >
        <Button variant="secondary" icon="plus" onClick={onNewJob}>
          {t("dashboard.newJob")}
        </Button>
      </WebEmptyState>
    </Card>
  );
}

/** `/`: the owner's Today (F7, design v4 web-today). */
export function DashboardPage() {
  const data = useDashboard();
  const businesses = useBusinesses();
  const started = useGetStarted(data.businessId);
  const now = useNow();
  // Only for the name: Today never waits for it or says it failed.
  const { data: login } = useQuery(myLoginQuery);
  const openNewJob = useOpenNewJob();
  // After a 403 or 404 the held board must not show.
  const board = data.state === "error" || data.state === "no_access" ? undefined : data.board;
  if (!board || data.businessId === null) {
    return (
      <>
        <PageHeader title={t("dashboard.title")} />
        <NoBoard data={data} />
      </>
    );
  }
  const { businessId } = data;
  // Outside the shell there is no drawer, so nothing that opens it.
  const newOwner = data.newOwner && openNewJob !== null;
  const newJob = () => openNewJob?.();
  const card = started ? (
    <GetStartedCard
      key={businessId}
      businessId={businessId}
      started={started}
      opensOf={(key) => {
        const opens = stepOpens(key, businessId, businesses);
        return opens === "new_job" && !openNewJob ? null : opens;
      }}
      onNewJob={newJob}
    />
  ) : null;
  return (
    <>
      <PageHeader
        title={greeting(now, board.timeZone, login?.name)}
        subtitle={subtitle(board, newOwner && card !== null)}
      />
      <StateBanner data={data} />
      <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-xxl)" }}>
        {card}
        <DayBody
          board={board}
          data={data}
          now={now}
          setUp={card !== null}
          onNewJob={newOwner ? newJob : null}
        />
      </div>
    </>
  );
}
