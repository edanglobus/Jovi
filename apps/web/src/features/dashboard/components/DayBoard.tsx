// Today in the new look (B904, design/v4/servlex-look/2-web-uses-its-width.webp): the blue card with the most
// urgent thing and the day's numbers, the jobs by step, and beside them the team's day. ADR 0028: today's
// page stands beside it until B920.
import {
  type Board,
  type BoardJob,
  callUrl,
  type DayCardAct,
  type DayStep,
  dayCustomer,
  dayTech,
} from "@jovi/shared";
import { Button, DayCard, FormNote, StepBar } from "@jovi/ui/web";
import { useState } from "react";
import { personName, t } from "../../../i18n";
import { Mascot } from "../../brand";
import {
  type AskTechs,
  GiveCheck,
  type GiveJob,
  type GiveTo,
  useFocusOnMoved,
  useOwnStep,
} from "../../jobs";
import {
  barParts,
  cardNumbers,
  cardProgress,
  cardWords,
  type DayOfBoard,
  type DayRow,
  dayGroups,
  dayOfBoard,
  isAllDone,
  laterGroup,
  type OwnStep,
} from "../day-look";
import "../day.css";
import type { DashboardData } from "../hooks/use-dashboard";
import type { OpenTodayJob } from "../hooks/use-today-job";
import type { NowJob } from "../today";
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
  const [picked, setPicked] = useState<DayStep | null>(null);
  const only = day.steps.some(({ step }) => step === picked) ? picked : null;
  // Its last job moved on: all steps show again, also once a new job comes to it.
  if (picked !== only) setPicked(only);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const own = useOwnStep(businessId);
  const calendar = schedule.show === "ready" ? schedule.calendar : null;
  const groups = dayGroups(of, only);
  const later = only ? null : laterGroup(of);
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
      {day.now.kind === "noJobs" ? null : <Head {...{ of, name, onAssign, onTake, onOpenJob }} />}
      <div className="today-columns">
        <div className="today-jobs">
          {day.steps.length > 0 && !day.worksAlone ? (
            <StepBar
              label={t("day.tiles")}
              parts={barParts(of, only)}
              isDone={isAllDone(of)}
              onPress={(id) => setPicked((before) => (before === id ? null : (id as DayStep)))}
            />
          ) : null}
          {own.problem ? <FormNote tone="error">{own.problem}</FormNote> : null}
          {day.isQuiet ? <Quiet {...{ of, name, hasMascot, onNewJob }} /> : null}
          {only ? null : <NeedsYou board={board} can={can} onOpenJob={onOpenJob} />}
          {groups.map((group) => (
            <DayJobs
              // By what shows, so a step opened alone starts with all of its jobs.
              key={`${group.id} ${only ?? ""}`}
              group={group}
              showsAll={only !== null || (group.id === "done" && groups.length === 1)}
              {...actions}
            />
          ))}
          {later ? <DayJobs group={later} {...actions} /> : null}
        </div>
        {day.worksAlone ? (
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

/** The one blue card: the day's progress in the logo, what matters most, and the numbers. */
function Head({
  of,
  name,
  onAssign,
  onTake,
  onOpenJob,
}: {
  of: DayOfBoard;
  name: string | null;
  onAssign: (job: BoardJob) => void;
  /** Nobody else can go, so nothing is asked. */
  onTake: (job: BoardJob) => void;
  onOpenJob: OpenTodayJob;
}) {
  const { title, line, act } = cardWords(of, name, false);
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
      numbers={cardNumbers(of)}
    />
  );
}

/** Nothing left to do until midnight: the one place on Today where the mascot stands. */
function Quiet({
  of,
  name,
  hasMascot,
  onNewJob,
}: {
  of: DayOfBoard;
  name: string | null;
  hasMascot: boolean;
  onNewJob: (() => void) | null;
}) {
  const isEmpty = of.day.now.kind === "noJobs";
  const quiet = name ? t("day.quietName", { name }) : t("day.quiet");
  const line = isEmpty ? onNewJob && t("dashboard.day.noJobsLine") : t("day.quietLine");
  return (
    <div className="today-quiet">
      <div>
        <h2>{isEmpty ? t("day.none") : quiet}</h2>
        {line ? <p>{line}</p> : null}
        {isEmpty && onNewJob ? (
          <Button variant="primary" icon="plus" onClick={onNewJob}>
            {t("dashboard.newJob")}
          </Button>
        ) : null}
      </div>
      {hasMascot ? <Mascot pose={isEmpty ? "wave" : "thumbs-up"} size={MASCOT} /> : null}
    </div>
  );
}
