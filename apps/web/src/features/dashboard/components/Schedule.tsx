import type { Board } from "@jovi/shared";
import { Badge, Button, ButtonLink, EmptyRow, GroupCard, HourLines, ListRow } from "@jovi/ui/web";
import { t } from "../../../i18n";
import { hourLabel } from "../../calendar";
import type { CloseRights } from "../../jobs";
import { AppLink } from "../../ui";
import type { ScheduleView } from "../dashboard";
import type { OpenTodayJob } from "../hooks/use-today-job";
import { type NowJob, type NowRights, scheduleRows } from "../today";
import { CloseButton } from "./CloseButton";
import { DoNowButton } from "./DoNow";

/** The day's jobs by start; a row opens its job. Its own read, so its own loading and error. */
export function Schedule({
  board,
  schedule,
  now,
  canClose,
  rights,
  onOpenJob,
  onDoNow,
  onRetry,
  canAdd,
  onFirstJob,
}: {
  board: Board;
  schedule: ScheduleView;
  now: Date;
  canClose: CloseRights;
  rights: NowRights;
  onOpenJob: OpenTodayJob;
  onDoNow: (job: NowJob) => void;
  onRetry: () => void;
  /** The person may add a job, so the calendar's free times open New job. */
  canAdd: boolean;
  /** The business has no job at all: opens New job. Null once it has one, or with no right to. */
  onFirstJob: (() => void) | null;
}) {
  const label = t("dashboard.schedule.openCalendar");
  const rows =
    schedule.show === "ready" ? scheduleRows(schedule.calendar, board, canClose, now, rights) : [];
  return (
    <GroupCard
      title={t("dashboard.schedule")}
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
      empty={schedule.show === "ready" ? <OpenDay canAdd={canAdd} onFirstJob={onFirstJob} /> : null}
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
      {rows.map((row) => (
        <ListRow
          key={row.id}
          time={row.time}
          bar={row.dot.tone}
          title={row.title}
          line={row.line || undefined}
          onOpen={() => onOpenJob(row.id)}
          end={
            <>
              <Badge {...row.dot}>{row.status}</Badge>
              {row.canClose ? (
                <CloseButton title={row.title} onClick={() => onOpenJob(row.id, "close")} />
              ) : null}
              {row.now ? <DoNowButton job={row.now} onPress={onDoNow} /> : null}
            </>
          }
          amount={row.price}
        />
      ))}
    </GroupCard>
  );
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
