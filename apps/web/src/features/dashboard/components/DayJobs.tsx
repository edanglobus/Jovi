// The day's jobs by step in the new look (B904): one line each. A row can be dragged onto a name of the team.
import type { Calendar } from "@jovi/shared";
import { Button, JobLine, JobRow, PaidMark, StepCard, StepCell, StepTitle } from "@jovi/ui/web";
import { useId, useState } from "react";
import { t } from "../../../i18n";
import { type GiveTo, jobRowId, TechPick } from "../../jobs";
import { type DayGroup, type DayRow, type OwnStep, wordsBesideNow } from "../day-look";
import type { OpenTodayJob } from "../hooks/use-today-job";
import type { NowJob } from "../today";
import { DoNowButton } from "./DoNow";

/** What a dragged job calls itself, so a dropped file or word is never taken for one. */
export const DRAGGED_JOB = "application/x-day-job";

/** As many jobs of a step show at once, so one busy step doesn't push the others out of sight. */
const SHOWN = 3;
/** Less the small button's own side (14 px and its line), so its words start where the rows do. */
const WORDS_AT_THE_EDGE = { marginInlineStart: "-15px" } as const;

export interface DayJobActions {
  businessId: string;
  me: string | null;
  worksAlone: boolean;
  timeZone: string;
  calendar: Calendar | null;
  /** Jobs whose tech or step is being saved. */
  isMoving: (jobId: string) => boolean;
  onOpenJob: OpenTodayJob;
  onGive: (row: DayRow, to: GiveTo) => void;
  onAsk: (row: DayRow, techIds: string[]) => void;
  onStep: (row: DayRow, step: OwnStep) => void;
  onDoNow: (job: NowJob) => void;
  /** Held by the mouse; null once it is let go. */
  onDrag: (jobId: string | null) => void;
}

export function DayJobs({
  group: { title, color, end, rows },
  showsAll = false,
  isPhone = false,
  ...actions
}: { group: DayGroup; showsAll?: boolean; isPhone?: boolean } & DayJobActions) {
  const [isOpen, setIsOpen] = useState(showsAll);
  const id = useId();
  const [isShut, setIsShut] = useState(false);
  const hidden = showsAll || isOpen ? 0 : Math.max(rows.length - SHOWN, 0);
  const shown = rows.slice(0, rows.length - hidden);
  if (isPhone) {
    const label = t("day.showMore", { count: hidden });
    return (
      <StepCard
        {...{ title, color, end }}
        more={hidden > 0 ? { label, onPress: () => setIsOpen(true) } : undefined}
      >
        {shown.map((row) => (
          <PhoneRow key={row.job.id} row={row} hasNow={showsAll} {...actions} />
        ))}
      </StepCard>
    );
  }
  return (
    <section aria-labelledby={id}>
      <StepTitle
        id={id}
        {...(color && { color })}
        // Closed, the title says how many there are.
        {...((end || isShut) && { end: end ?? String(rows.length) })}
        fold={{ isOpen: !isShut, onToggle: () => setIsShut(!isShut) }}
      >
        {title}
      </StepTitle>
      {isShut ? null : (
        <ul className="today-rows">
          {shown.map((row) => (
            <Row key={row.job.id} row={row} {...actions} />
          ))}
        </ul>
      )}
      {hidden > 0 && !isShut ? (
        <Button
          variant="tertiary"
          size="sm"
          style={WORDS_AT_THE_EDGE}
          onClick={() => setIsOpen(true)}
        >
          {t("day.showMore", { count: hidden })}
        </Button>
      ) : null}
    </section>
  );
}

/** Its next step, or who has it: a list of who can go opens from it. */
function Who({ row, ...actions }: { row: DayRow } & DayJobActions) {
  const { job, step } = row;
  const isBusy = actions.isMoving(job.id);
  return step ? (
    <Button
      variant="soft"
      size="sm"
      aria-label={step.spoken}
      disabled={isBusy}
      onClick={() => actions.onStep(row, step)}
    >
      {step.label}
    </Button>
  ) : (
    <TechPick
      row={row}
      businessId={actions.businessId}
      me={actions.me}
      worksAlone={actions.worksAlone}
      isMoving={isBusy}
      timeZone={actions.timeZone}
      calendar={actions.calendar}
      onGive={(to) => actions.onGive(row, to)}
      onAsk={(techIds) => actions.onAsk(row, techIds)}
    />
  );
}

/** As in the phone app: one button at most. `hasNow`: its step shows alone, so Do it now has room (a swipe there). */
function PhoneRow({ row, hasNow, ...actions }: { row: DayRow; hasNow: boolean } & DayJobActions) {
  const { job, title, live, step, canGive, startNow } = row;
  const hasButton = step !== null || (canGive && row.tech === null);
  const now = hasNow && !hasButton ? startNow : null;
  return (
    <JobRow
      id={jobRowId(job.id)}
      className="today-row"
      title={title}
      live={live}
      {...(now ? wordsBesideNow(row) : row.phone)}
      isMoving={actions.isMoving(job.id)}
      onOpen={() => actions.onOpenJob(job.id)}
      action={
        now ? (
          <DoNowButton job={now} onPress={actions.onDoNow} />
        ) : hasButton ? (
          <Who row={row} {...actions} />
        ) : null
      }
    />
  );
}

function Row({ row, ...actions }: { row: DayRow } & DayJobActions) {
  const { job, time, title, mark, live, line, price, cell, startNow, canGive } = row;
  const { onOpenJob, onDrag, isMoving } = actions;
  const isBusy = isMoving(job.id);
  const canDrag = canGive && !isBusy;
  const Cell = cell?.isMoney ? PaidMark : StepCell;
  return (
    <JobLine
      id={jobRowId(job.id)}
      className="today-row"
      time={time}
      title={title}
      mark={mark}
      live={live}
      line={line}
      price={price}
      isMoving={isBusy}
      onOpen={() => onOpenJob(job.id)}
      who={<Who row={row} {...actions} />}
      cell={
        cell ? (
          <Cell color={cell.color}>{cell.words}</Cell>
        ) : startNow ? (
          <span className="today-now">
            <DoNowButton job={startNow} onPress={actions.onDoNow} />
          </span>
        ) : null
      }
      {...(canDrag && {
        draggable: true,
        onDragStart: (event) => {
          event.dataTransfer.effectAllowed = "move";
          // Firefox starts a drag only with something in it. Never the customer: it can land in another app.
          event.dataTransfer.setData(DRAGGED_JOB, "1");
          onDrag(job.id);
        },
        onDragEnd: () => onDrag(null),
      })}
    />
  );
}
