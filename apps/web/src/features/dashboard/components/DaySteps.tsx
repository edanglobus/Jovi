// Today's jobs by the step each one stands at (../day-steps.ts); a row opens its job. The day is its own
// read, so it has its own loading and error; what the board says can't wait shows without it.
import { type Board, type BoardJob, statusDot } from "@jovi/shared";
import {
  Button,
  ButtonLink,
  EmptyRow,
  GroupCard,
  HourLines,
  ListRow,
  StepSection,
} from "@jovi/ui/web";
import { t } from "../../../i18n";
import { hourLabel } from "../../calendar";
import { callTech } from "../../jobs";
import { AppLink } from "../../ui";
import type { ScheduleView } from "../dashboard";
import { type DayStep, daySteps, type StepRights, type StepRow } from "../day-steps";
import type { OpenTodayJob } from "../hooks/use-today-job";
import type { NowJob } from "../today";
import { CloseButton } from "./CloseButton";
import { DoNowButton } from "./DoNow";

interface StepActions {
  onOpenJob: OpenTodayJob;
  onAssign: (job: BoardJob) => void;
  onDoNow: (job: NowJob) => void;
}

/** More done jobs than this are one row that opens. */
const DONE_SHOWN = 3;

export function DaySteps({
  board,
  schedule,
  now,
  can,
  onRetry,
  canAdd,
  onFirstJob,
  ...actions
}: {
  board: Board;
  schedule: ScheduleView;
  now: Date;
  can: StepRights;
  onRetry: () => void;
  /** The person may add a job, so the calendar's free times open New job. */
  canAdd: boolean;
  /** The business has no job at all: opens New job. Null once it has one, or with no right to. */
  onFirstJob: (() => void) | null;
} & StepActions) {
  const calendar = schedule.show === "ready" ? schedule.calendar : null;
  const steps = daySteps(board, calendar, { now, can });
  const late = steps.flatMap(({ rows }) => rows).filter(({ note }) => note === "late").length;
  const label = t("dashboard.schedule.openCalendar");
  return (
    <GroupCard
      title={t("dashboard.steps")}
      line={late > 0 ? t("dashboard.steps.lateCount", { count: late }) : null}
      action={
        <ButtonLink
          href="/calendar"
          variant="tertiary"
          size="sm"
          render={<AppLink href="/calendar">{label}</AppLink>}
        >
          {label}
        </ButtonLink>
      }
      {...(schedule.show === "loading" && { note: t("ui.loading") })}
      empty={calendar ? <OpenDay canAdd={canAdd} onFirstJob={onFirstJob} /> : null}
    >
      {schedule.show === "failed" ? (
        <ListRow
          title={t("dashboard.schedule.error")}
          end={
            <Button variant="secondary" size="sm" onClick={onRetry}>
              {t("ui.error.retry")}
            </Button>
          }
        />
      ) : null}
      {steps.map(({ step, rows }) => (
        <StepSection
          key={step}
          title={t(step === "offered" ? "dashboard.steps.offered" : `status.${step}`)}
          line={t(`dashboard.steps.line.${step}`)}
          count={rows.length}
          folds={step === "done" && rows.length > DONE_SHOWN}
          {...dotOf(step)}
        >
          {rows.map((row) => (
            <JobRow key={row.id} row={row} {...actions} />
          ))}
        </StepSection>
      ))}
    </GroupCard>
  );
}

const dotOf = (step: DayStep) => statusDot(step === "needs_tech" ? "new" : step);

function JobRow({ row, ...actions }: { row: StepRow } & StepActions) {
  return (
    <ListRow
      time={row.time}
      title={row.title}
      line={row.line || undefined}
      tone={row.note === "late" || row.note === "waiting" ? "warning" : "neutral"}
      onOpen={() => actions.onOpenJob(row.id)}
      end={<RowButton {...{ row, ...actions }} />}
      amount={row.price}
    />
  );
}

function RowButton({ row, onOpenJob, onAssign, onDoNow }: { row: StepRow } & StepActions) {
  const { button, title } = row;
  switch (button?.kind) {
    case "assign": {
      const words = t("dashboard.needsYou.assign");
      return (
        <Button
          variant="secondary"
          size="sm"
          aria-label={t("dashboard.needsYou.buttonFor", { button: words, title })}
          onClick={() => onAssign(button.job)}
        >
          {words}
        </Button>
      );
    }
    case "call": {
      const call = callTech(button, title);
      return (
        <ButtonLink variant="secondary" size="sm" href={call.href}>
          {call.label}
        </ButtonLink>
      );
    }
    case "close":
      return <CloseButton title={title} onClick={() => onOpenJob(row.id, "close")} />;
    case "now":
      return <DoNowButton job={button.job} onPress={onDoNow} />;
    default:
      return null;
  }
}

const HOURS = [9, 12, 15, 18].map((hour) => hourLabel(hour));

/** A day with no jobs still looks like a day (design/v4/empty-states/web-today.png). */
function OpenDay({ canAdd, onFirstJob }: { canAdd: boolean; onFirstJob: (() => void) | null }) {
  return (
    <>
      {onFirstJob ? (
        <EmptyRow title={t("dashboard.firstJob")} body={t("dashboard.firstJobBody")}>
          <Button variant="secondary" size="sm" icon="plus" onClick={onFirstJob}>
            {t("dashboard.newJob")}
          </Button>
        </EmptyRow>
      ) : (
        <EmptyRow
          icon="calendar"
          title={t("dashboard.schedule.none")}
          body={canAdd ? t("dashboard.schedule.noneBody") : undefined}
        />
      )}
      <HourLines hours={HOURS} />
    </>
  );
}
