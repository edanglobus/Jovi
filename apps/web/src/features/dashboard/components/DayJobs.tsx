// The day's jobs by step in the new look (B904): one line each. A row can be dragged onto a name of the team.
import type { Calendar } from "@jovi/shared";
import { Button, JobLine, StepCell, StepTitle } from "@jovi/ui/web";
import { useId, useState } from "react";
import { t } from "../../../i18n";
import { type GiveTo, jobRowId, TechPick } from "../../jobs";
import type { DayGroup, DayRow, OwnStep } from "../day-look";
import type { OpenTodayJob } from "../hooks/use-today-job";
import type { NowJob } from "../today";
import { DoNowButton } from "./DoNow";

/** What a dragged job calls itself, so a dropped file or word is never taken for one. */
export const DRAGGED_JOB = "application/x-day-job";

/** As many jobs of a step show at once, so one busy step doesn't push the others out of sight. */
const SHOWN = 3;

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
  ...actions
}: { group: DayGroup; showsAll?: boolean } & DayJobActions) {
  const [isOpen, setIsOpen] = useState(showsAll);
  const id = useId();
  const hidden = showsAll || isOpen ? 0 : Math.max(rows.length - SHOWN, 0);
  return (
    <section aria-labelledby={id}>
      <StepTitle id={id} {...(color && { color })} {...(end && { end })}>
        {title}
      </StepTitle>
      <ul className="today-rows">
        {rows.slice(0, rows.length - hidden).map((row) => (
          <Row key={row.job.id} row={row} {...actions} />
        ))}
      </ul>
      {hidden > 0 ? (
        <Button
          variant="tertiary"
          size="sm"
          // Its words start where the rows do.
          style={{ marginInlineStart: "-15px" }}
          onClick={() => setIsOpen(true)}
        >
          {t("day.showMore", { count: hidden })}
        </Button>
      ) : null}
    </section>
  );
}

function Row({ row, ...actions }: { row: DayRow } & DayJobActions) {
  const { job, time, title, mark, line, price, step, cell, startNow, canGive } = row;
  const { onOpenJob, onDrag, isMoving } = actions;
  const isBusy = isMoving(job.id);
  const canDrag = canGive && !isBusy;
  return (
    <JobLine
      id={jobRowId(job.id)}
      className="today-row"
      time={time}
      title={title}
      mark={mark}
      line={line}
      price={price}
      isMoving={isBusy}
      onOpen={() => onOpenJob(job.id)}
      who={
        step ? (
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
        )
      }
      cell={
        cell ? (
          <StepCell color={cell.color}>{cell.words}</StepCell>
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
