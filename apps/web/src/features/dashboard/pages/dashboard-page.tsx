import {
  type Board,
  type BoardJob,
  type CalendarJob,
  firstNameOf,
  type GetStarted,
} from "@jovi/shared";
import { DRAWER_ROOM, StatStrip } from "@jovi/ui/web";
import { useQuery } from "@tanstack/react-query";
import type { ComponentProps, CSSProperties, ReactNode } from "react";
import { t } from "../../../i18n";
import { useDayOnPage } from "../../appearance";
import { useBusinesses } from "../../auth";
import { AssignJob, dayTitle, JobSide } from "../../calendar";
import { type Given, LateAssigns, lateOnce, useAskTechs, useGiveJob } from "../../jobs";
import { useIsNewLook } from "../../new-look";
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
  usePhoneWindow,
  useSentMessage,
} from "../../ui";
import { ComingUp } from "../components/ComingUp";
import { DayBoard } from "../components/DayBoard";
import { DaySteps } from "../components/DaySteps";
import { DoNowCheck } from "../components/DoNow";
import { GetStartedCard, GetStartedLine } from "../components/GetStartedCard";
import { NeedsYou } from "../components/NeedsYou";
import { YourTechs } from "../components/YourTechs";
import { bannerState, streetJobs } from "../dashboard";
import { hasFirstJob, stepOpens } from "../get-started";
import { useAssigning } from "../hooks/use-assigning";
import { type DashboardData, useDashboard } from "../hooks/use-dashboard";
import { useDoNow } from "../hooks/use-do-now";
import { useGetStarted } from "../hooks/use-get-started";
import { type OpenTodayJob, useTodayJob } from "../hooks/use-today-job";
import { dayStats, greeting, jobDay, type NowJob, subtitle } from "../today";

const columns: CSSProperties = {
  display: "flex",
  flexWrap: "wrap",
  alignItems: "start",
  gap: "var(--space-xl)",
};
/** One under the other when the page is too narrow for both. */
const column = (grow: number, min: number): CSSProperties => ({
  display: "flex",
  flexDirection: "column",
  gap: "var(--space-xl)",
  flex: `${grow} 1 ${min}px`,
  minInlineSize: `min(100%, ${min}px)`,
});

/** The day in one line. What waits and the day's jobs, beside the techs and the days after it. */
function TodayBody({
  board,
  data,
  now,
  onAssign,
  onOpenJob,
  onDoNow,
  onFirstJob,
}: {
  board: Board;
  data: DashboardData;
  now: Date;
  onAssign: (job: BoardJob) => void;
  onOpenJob: OpenTodayJob;
  onDoNow: (job: NowJob) => void;
  /** The business has no job at all: opens New job. */
  onFirstJob: (() => void) | null;
}) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-xxl)" }}>
      <StatStrip items={dayStats(board)} />
      <div style={columns}>
        <div style={column(3, 440)}>
          <DaySteps
            board={board}
            schedule={data.schedule}
            now={now}
            can={data.can}
            onAssign={onAssign}
            onOpenJob={onOpenJob}
            onDoNow={onDoNow}
            onRetry={data.retrySchedule}
            canAdd={data.can.create}
            onFirstJob={onFirstJob}
          />
        </div>
        <div style={column(2, 320)}>
          <NeedsYou board={board} can={data.can} onOpenJob={onOpenJob} />
          <YourTechs
            board={board}
            calendar={data.schedule.show === "ready" ? data.schedule.calendar : null}
          />
          <ComingUp board={board} rights={data.can.now} onOpenJob={onOpenJob} onDoNow={onDoNow} />
        </div>
      </div>
    </div>
  );
}

/** Who got a job, for the message. */
const sentOf = ({ businessId, job, to }: Given, me: string | null) => ({
  businessId,
  what: job.customerName ?? job.jobType.name,
  tech: to.name,
  isMine: to.id === me,
});

/** The day by the business's clock, over the page. */
function DayHeader({
  isNewLook,
  isPhone,
  board,
  now,
  name,
  isSettingUp,
}: {
  isNewLook: boolean;
  isPhone: boolean;
  board: Board;
  now: Date;
  name: string | null | undefined;
  isSettingUp: boolean;
}) {
  if (isNewLook) {
    const date = dayTitle(board.day);
    // Over the title, as in the phone app.
    const line = isPhone ? { eyebrow: date } : { subtitle: date };
    return <PageHeader title={t("day.title")} {...line} />;
  }
  const title = greeting(now, board.timeZone, name);
  return <PageHeader title={title} subtitle={subtitle(board, isSettingUp)} />;
}

/** The new look beside today's page, until B920. */
function Day({
  isNewLook,
  name,
  isNewOwner,
  card,
  isInDay,
  ...day
}: Omit<ComponentProps<typeof DayBoard>, "name" | "setup"> & {
  isNewLook: boolean;
  /** The whole name; none while it is not known. */
  name: string | null | undefined;
  /** The business has no job at all. */
  isNewOwner: boolean;
  /** Get started, over the day or among its parts. */
  card: ReactNode;
  isInDay: boolean;
}) {
  return (
    <>
      {isInDay ? null : card}
      {isNewLook ? (
        <DayBoard
          // Not the card's key: they stand side by side.
          key={`day ${day.businessId}`}
          {...day}
          name={firstNameOf(name) || null}
          setup={isInDay ? card : null}
        />
      ) : (
        <TodayBody {...day} onFirstJob={isNewOwner ? day.onNewJob : null} />
      )}
    </>
  );
}

/** Get started as the day's card, or as one line over the day (B950). */
function Checklist({
  isOneLine,
  ...props
}: ComponentProps<typeof GetStartedCard> & { isOneLine: boolean }) {
  return isOneLine ? <GetStartedLine {...props} /> : <GetStartedCard {...props} />;
}

/** `hasCard`: the big card shows or may still come, so the mascot waits. */
function checklistRoom(
  started: GetStarted | null,
  isWaiting: boolean,
  isNewLook: boolean,
  isPhone: boolean,
) {
  const isOneLine = isNewLook && started !== null && hasFirstJob(started);
  // The day comes first in a phone's window.
  const isInDay = isPhone && isOneLine;
  return { isOneLine, isInDay, hasCard: isWaiting || (started !== null && !isOneLine) };
}

/** What shows when there is no board to show. */
function NoBoard({ data }: { data: DashboardData }) {
  if (data.state === "loading") return <LoadingState hasDayCard />;
  if (data.state === "no_access") {
    return (
      <EmptyState icon="user" title={t("dashboard.noAccess")} body={t("dashboard.noAccessBody")} />
    );
  }
  if (data.state === "offline") return <OfflineBanner onRetry={data.retry} />;
  return (
    <ErrorState isPage title={t("dashboard.error")} onRetry={data.retry} retryVariant="secondary" />
  );
}

/** The offline or "Couldn't refresh" banner above a held board; nothing otherwise. */
function StateBanner({ data }: { data: DashboardData }) {
  const state = bannerState(data.state, data.schedule);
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
  const businesses = useBusinesses();
  const { started, isWaiting } = useGetStarted(data.businessId);
  const now = useNow();
  // Only for the name: Today never waits for it or says it failed.
  const { data: login } = useQuery(myLoginQuery);
  const openNewJob = useOpenNewJob();
  // After a 403 or 404 the held board must not show.
  const board = data.state === "error" || data.state === "no_access" ? undefined : data.board;
  const shownId = board ? data.businessId : null;
  // Outside the shell there is no drawer, so nothing that opens it.
  const newOwner = data.newOwner && openNewJob !== null;
  const assigning = useAssigning(shownId, data.can.assign);
  const { say, sayDone } = useSentMessage(shownId);
  const asking = useAskTechs(shownId, sayDone);
  const doNow = useDoNow(shownId);
  const { side, onOpenJob, hasPanel } = useTodayJob(data.businessId, board, data.schedule);
  const isNewLook = useIsNewLook();
  const isPhone = usePhoneWindow();
  const give = useGiveJob<BoardJob>(shownId, (given) => {
    const { job, to } = given;
    const onChange = () =>
      onAssign({ ...job, status: "accepted", techId: to.id, techName: to.name });
    say({ ...sentOf(given, data.can.now.userId), onChange });
  });
  const { isOneLine, isInDay, hasCard } = checklistRoom(started, isWaiting, isNewLook, isPhone);
  const street = streetJobs(board, data.state, data.schedule);
  // In the new look he stands in the page, so the picture behind it never has him.
  useDayOnPage(isNewLook ? { jobs: null, hasMascot: true } : { jobs: street, hasMascot: hasCard });
  // One panel at a time: the pressed job's, or Assign.
  const onOpen: OpenTodayJob = (jobId, to) => {
    assigning.onReplace();
    onOpenJob(jobId, to);
  };
  const onAssign = (next: BoardJob, sent?: CalendarJob) => {
    // The new look has one way to give a job: who can take it is the first thing in its panel (B957).
    if (isNewLook && hasPanel(next.id)) return onOpen(next.id);
    side.onReplace();
    assigning.onOpen(next, sent);
  };
  if (!board || data.businessId === null) {
    return (
      <div>
        {/* The other lines name a job, which may not show now. */}
        <LateAssigns late={side.panel.late.filter((one) => one.isDone)} />
        <PageHeader title={t("dashboard.title")} />
        <NoBoard data={data} />
      </div>
    );
  }
  const { businessId } = data;
  const { job } = assigning;
  const newJob = () => openNewJob?.();
  const card = started ? (
    <Checklist
      key={businessId}
      isOneLine={isOneLine}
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
      {/* Its own layer, so nothing here is over an open panel, which keeps its room free. */}
      <div className={job || side.job ? DRAWER_ROOM : undefined} style={{ isolation: "isolate" }}>
        <LateAssigns late={lateOnce(give.late, lateOnce(assigning.late, side.panel.late))} />
        <DayHeader
          isNewLook={isNewLook}
          isPhone={isPhone}
          board={board}
          now={now}
          name={login?.name}
          isSettingUp={newOwner && card !== null}
        />
        <StateBanner data={data} />
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-xxl)" }}>
          <Day
            card={card}
            isInDay={isInDay}
            isNewLook={isNewLook}
            businessId={businessId}
            board={board}
            data={data}
            now={now}
            name={login?.name}
            give={give}
            asking={asking}
            hasMascot={!hasCard}
            onAssign={onAssign}
            onOpenJob={onOpen}
            onDoNow={doNow.onOpen}
            onNewJob={data.can.create && openNewJob ? newJob : null}
            isNewOwner={newOwner}
          />
        </div>
      </div>
      <DoNowCheck {...doNow} />
      <JobSide view={side} />
      {job ? (
        <AssignJob
          key={job.id}
          jobId={job.id}
          job={assigning.sent}
          day={jobDay(job, board.timeZone)}
          title={job.jobType.name}
          now={now}
          onClose={() => assigning.onClose(job.id)}
          onChanged={assigning.onChanged}
          onLate={assigning.onLate}
          onSent={({ businessId: of, job: sent, tech }) =>
            say({
              businessId: of,
              what: sent.customerName ?? sent.jobType.name,
              tech,
              onChange: () => onAssign(job, sent),
            })
          }
          returnTo={assigning.returnTo}
        />
      ) : null}
    </>
  );
}
