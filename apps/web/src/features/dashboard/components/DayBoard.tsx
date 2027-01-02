// Today in the new look (B904, design/v4/servlex-look/2-web-uses-its-width.webp): the blue card with the most
// urgent thing and the day's numbers, the jobs by step, and beside them the team's day. ADR 0028: today's
// page stands beside it until B920.
import {
  type Board,
  type BoardJob,
  callUrl,
  type DayCardAct,
  type DayTileId,
  dayCustomer,
  dayTech,
} from "@jovi/shared";
import { ButtonLink, DayCard, EmptyState, FormNote } from "@jovi/ui/web";
import { type ReactNode, useState } from "react";
import { personName, t } from "../../../i18n";
import { Mascot, objects } from "../../brand";
import {
  type AskTechs,
  GiveCheck,
  type GiveJob,
  type GiveTo,
  useFocusOnMoved,
  useOwnStep,
} from "../../jobs";
import { AppLink, usePhoneWindow, useTallWindow } from "../../ui";
import {
  cardNumbers,
  cardProgress,
  cardWords,
  type DayGroup,
  type DayOfBoard,
  type DayRow,
  dayGroups,
  dayOfBoard,
  isEmptyDay,
  laterGroup,
  type OwnStep,
} from "../day-look";
import "../day.css";
import type { DashboardData } from "../hooks/use-dashboard";
import type { OpenTodayJob } from "../hooks/use-today-job";
import type { NowJob } from "../today";
import { DayBar, PhoneCounts, usePickedSteps } from "./DayCounts";
import { DayJobs } from "./DayJobs";
import { DayTeam } from "./DayTeam";
import { NeedsYou } from "./NeedsYou";
import { OwnDay } from "./OwnDay";

const MASCOT = 104;

export function DayBoard({
  businessId,
  board,
  data,
  now,
  name,
  give,
  asking,
  hasMascot,
  setup,
  onAssign,
  onOpenJob,
  onDoNow,
  onNewJob,
}: {
  businessId: string;
  board: Board;
  data: DashboardData;
  now: Date;
  /** The first name of who reads it. */
  name: string | null;
  give: GiveJob<BoardJob>;
  asking: AskTechs;
  /** False when another card shows him: never two on a page. */
  hasMascot: boolean;
  /** Over the jobs: what is left to set up, in a phone's window. */
  setup?: ReactNode;
  onAssign: (job: BoardJob) => void;
  onOpenJob: OpenTodayJob;
  onDoNow: (job: NowJob) => void;
  /** Null for who can't add a job. */
  onNewJob: (() => void) | null;
}) {
  const { can, schedule } = data;
  const me = can.now.userId;
  const of = dayOfBoard(board, now, can);
  const { day } = of;
  const isPhone = usePhoneWindow();
  const picked = usePickedSteps(of, isPhone);
  const only = picked.steps;
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const own = useOwnStep(businessId);
  const calendar = schedule.show === "ready" ? schedule.calendar : null;
  const groups = dayGroups(of, only);
  const later = only ? null : laterGroup(of);
  const fits = useDayFits(groups);
  const laterFits = useDayFits(later ? [...groups, later] : groups);
  // As it is now: its tech can press On my way while it is held.
  const dragged =
    [...groups, ...(later ? [later] : [])]
      .flatMap(({ rows }) => rows)
      .find(({ job, canGive }) => canGive && job.id === draggedId)?.job ?? null;
  const keepFocusOn = useFocusOnMoved(board);
  const onGive = ({ job }: DayRow, to: GiveTo) => {
    keepFocusOn(job.id);
    give.onGive(job, to);
  };
  const actions = {
    businessId,
    me,
    worksAlone: day.worksAlone,
    timeZone: board.timeZone,
    calendar,
    isMoving: (jobId: string) =>
      give.sending.has(jobId) || asking.isAsking(jobId) || own.movingId === jobId,
    onOpenJob,
    onGive,
    onAsk: ({ job, title }: DayRow, techIds: string[]) => {
      keepFocusOn(job.id);
      asking.onAsk(job.id, title, techIds);
    },
    onStep: ({ job }: DayRow, { to }: OwnStep) => {
      if (to === "close") return onOpenJob(job.id, "close");
      keepFocusOn(job.id);
      own.onStep(job, to);
    },
    onDoNow,
    onDrag: setDraggedId,
  };
  const onTake = (job: BoardJob) =>
    me ? give.onGive(job, { id: me, name: t("day.you") }) : onAssign(job);
  return (
    <div className="today-day">
      <Head {...{ of, name, isPhone, onAssign, onTake, onOpenJob }} canAdd={onNewJob !== null} />
      <div className="today-columns">
        <div className="today-jobs">
          {isPhone ? null : <DayBar {...{ of, picked }} />}
          {own.problem ? <FormNote tone="error">{own.problem}</FormNote> : null}
          <NothingAhead {...{ of, name, hasMascot }} />
          {isPhone ? <PhoneCounts {...{ of, picked }} /> : null}
          {setup}
          {only === null ? (
            <>
              <NeedsYou board={board} can={can} onOpenJob={onOpenJob} />
              <NoJobs {...{ of, hasMascot }} canAdd={onNewJob !== null} />
            </>
          ) : (
            <NothingHere tile={groups.length === 0 ? picked.tile : null} hasMascot={hasMascot} />
          )}
          {groups.map((group) => (
            <DayJobs
              key={`${group.id} ${picked.key}`}
              group={group}
              isPhone={isPhone}
              showsAll={only !== null || fits || (group.id === "done" && groups.length === 1)}
              {...actions}
            />
          ))}
          {later ? (
            <DayJobs group={later} isPhone={isPhone} showsAll={laterFits} {...actions} />
          ) : null}
        </div>
        {/* The phone app's Today is the jobs alone; where the team is stands in Calendar and Team. */}
        {isPhone ? null : day.worksAlone ? (
          <OwnDay
            of={of}
            schedule={schedule}
            onOpenJob={onOpenJob}
            slotFor={{ businessId, techId: me }}
            canAdd={onNewJob !== null}
            onRetry={data.retrySchedule}
          />
        ) : (
          <DayTeam
            of={of}
            schedule={schedule}
            dragged={dragged}
            onDrop={(to) => {
              if (dragged) give.onGive(dragged, to);
              setDraggedId(null);
            }}
            onRetry={data.retrySchedule}
          />
        )}
      </div>
      <GiveCheck give={give} me={me} calendar={calendar} onPickAnother={onAssign} />
    </div>
  );
}

/** Over the jobs: the page's top, Get started, the blue card and the bar of steps. */
const OVER_JOBS = 330;
const GROUP = 56;
const ROW = 45;

/** A tall window has room for every job, so none hides behind "Show more" (B952). */
function useDayFits(groups: readonly DayGroup[]): boolean {
  const rows = groups.reduce((count, group) => count + group.rows.length, 0);
  const isPhone = usePhoneWindow();
  const isTall = useTallWindow(OVER_JOBS + groups.length * GROUP + rows * ROW);
  return isTall && !isPhone;
}

/** A pressed tile may count no job: what comes there, and when. */
const NothingHere = ({ tile, hasMascot }: { tile: DayTileId | null; hasMascot: boolean }) =>
  tile ? (
    <QuietNote
      title={t(`day.tile.empty.${tile}`)}
      line={t(`day.tile.emptyLine.${tile}`)}
      hasMascot={hasMascot}
    />
  ) : null;

/** The one blue card: the day's progress in the logo, what matters most, and the numbers. */
function Head({
  of,
  name,
  isPhone,
  canAdd,
  onAssign,
  onTake,
  onOpenJob,
}: {
  of: DayOfBoard;
  name: string | null;
  /** There the numbers have a card of their own. */
  isPhone: boolean;
  canAdd: boolean;
  onAssign: (job: BoardJob) => void;
  /** Nobody else can go, so nothing is asked. */
  onTake: (job: BoardJob) => void;
  onOpenJob: OpenTodayJob;
}) {
  const { title, line, act } = cardWords(of, name, canAdd);
  const button = (one: DayCardAct) => {
    const { job } = one;
    if (one.kind === "call") {
      const label = t("day.call");
      const onPress = () => window.location.assign(callUrl(one.phone));
      return { label, spoken: `${label} ${dayTech(job, { personName })}`, onPress };
    }
    if (one.kind === "assign") {
      if (!of.can.assign) return undefined;
      const [label, onPress] = of.day.worksAlone
        ? [t("day.take"), () => onTake(job)]
        : [t("dashboard.needsYou.assign"), () => onAssign(job)];
      return { label, spoken: `${label} ${dayCustomer(job)}`, onPress };
    }
    const label = t("day.open");
    return { label, spoken: `${label} ${dayCustomer(job)}`, onPress: () => onOpenJob(job.id) };
  };
  return (
    <DayCard
      progress={cardProgress(of)}
      title={title}
      line={line}
      action={act && button(act)}
      numbers={isPhone ? [] : cardNumbers(of)}
    />
  );
}

/** A day with no jobs (B953). New job is at the top of the page, so the buttons here are the other things to do. */
function NoJobs({
  of,
  canAdd,
  hasMascot,
}: {
  of: DayOfBoard;
  canAdd: boolean;
  hasMascot: boolean;
}) {
  if (!isEmptyDay(of)) return null;
  const { actions } = of.can.now;
  const words = canAdd
    ? { title: t("dashboard.day.ready"), body: t("dashboard.day.readyBody") }
    : { title: t("dashboard.day.nothingPlanned"), body: t("dashboard.day.nothingPlannedBody") };
  return (
    <EmptyState
      {...words}
      className={hasMascot ? "today-empty" : "today-empty is-low"}
      object={hasMascot ? objects.today : objects.jobs}
    >
      <OpenPage href="/calendar" label={t("dashboard.schedule.openCalendar")} />
      {actions.includes("customer.view") ? (
        <OpenPage href="/customers" label={t("dashboard.day.findCustomer")} />
      ) : null}
    </EmptyState>
  );
}

const OpenPage = ({ href, label }: { href: string; label: string }) => (
  <ButtonLink variant="secondary" href={href} render={<AppLink href={href}>{label}</AppLink>}>
    {label}
  </ButtonLink>
);

/** Nothing left to do until midnight: the mascot stands beside the words. */
function NothingAhead({
  of: { day },
  name,
  hasMascot,
}: {
  of: DayOfBoard;
  name: string | null;
  hasMascot: boolean;
}) {
  if (!day.isQuiet || day.now.kind === "noJobs") return null;
  return <QuietNote title={t("day.quietMore")} line={t("day.quietLine")} hasMascot={hasMascot} />;
}

function QuietNote({
  title,
  line,
  hasMascot,
}: {
  title: string;
  line: string;
  hasMascot: boolean;
}) {
  return (
    <div className="today-quiet" role="status">
      <div>
        <h2>{title}</h2>
        <p>{line}</p>
      </div>
      {hasMascot ? <Mascot pose="thumbs-up" size={MASCOT} /> : null}
    </div>
  );
}
