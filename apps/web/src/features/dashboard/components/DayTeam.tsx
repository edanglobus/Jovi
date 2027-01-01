// The team's day beside the jobs (B904): where each one is, and their jobs along the hours. A job dropped on a
// name goes to them; the same can be done from the job's row, with keys too.
import type { BoardJob, Calendar } from "@jovi/shared";
import { Button, TeamDay, TeamDayHours } from "@jovi/ui/web";
import { type DragEvent, useState } from "react";
import { t } from "../../../i18n";
import type { GiveTo } from "../../jobs";
import { dayHourLabels } from "../../ui";
import type { ScheduleView } from "../dashboard";
import { type DayOfBoard, nowPercent, opensAt, teamRows } from "../day-look";
import { timeOf } from "../today";
import { DRAGGED_JOB } from "./DayJobs";

const isJob = ({ dataTransfer }: DragEvent) => dataTransfer.types.includes(DRAGGED_JOB);

export function DayTeam({
  of,
  schedule,
  dragged,
  onDrop,
  onRetry,
}: {
  of: DayOfBoard;
  schedule: ScheduleView;
  /** The job that is held now. */
  dragged: BoardJob | null;
  onDrop: (to: GiveTo) => void;
  onRetry: () => void;
}) {
  const [overId, setOverId] = useState<string | null>(null);
  const { board, now, can } = of;
  const calendar: Calendar | null = schedule.show === "ready" ? schedule.calendar : null;
  const rows = teamRows(of, calendar);
  const dropOn = (id: string, name: string) =>
    dragged && dragged.techId !== id
      ? {
          // Without this the browser refuses the drop.
          onDragOver: (event: DragEvent) => {
            if (isJob(event)) event.preventDefault();
          },
          onDragEnter: (event: DragEvent) => {
            if (isJob(event)) setOverId(id);
          },
          onDragLeave: (event: DragEvent) => {
            // Going over a word of the same card is not leaving it.
            const isInside =
              event.relatedTarget instanceof Node &&
              event.currentTarget.contains(event.relatedTarget);
            if (!isInside) setOverId(null);
          },
          onDrop: (event: DragEvent) => {
            if (!isJob(event)) return;
            event.preventDefault();
            setOverId(null);
            onDrop({ id, name });
          },
        }
      : {};
  return (
    <section aria-label={t("dashboard.day.team")} className="today-side">
      <header>
        <h2>{t("dashboard.day.team")}</h2>
        <span>{timeOf(now.toISOString(), board.timeZone)}</span>
      </header>
      <TeamDayHours
        label={t("dashboard.day.hours")}
        hours={dayHourLabels()}
        opensAt={opensAt(of)}
        earlier={t("dashboard.day.earlier")}
        later={t("dashboard.day.later")}
      >
        {rows.map(({ id, name, shownName, isMe, line, color, bars }) => {
          const isOver = dragged !== null && overId === id;
          const drop = t(isMe ? "dashboard.day.dropToTake" : "dashboard.day.dropToSend");
          return (
            <TeamDay
              key={id}
              name={name}
              shownName={shownName}
              line={isOver ? drop : line}
              {...(color && !isOver && { color })}
              bars={bars}
              now={nowPercent(of)}
              isOver={isOver}
              {...dropOn(id, name)}
            />
          );
        })}
      </TeamDayHours>
      {schedule.show === "failed" ? (
        <div role="alert" className="today-note">
          <p>{t("dashboard.day.teamFailed")}</p>
          <Button variant="secondary" size="sm" onClick={onRetry}>
            {t("ui.error.retry")}
          </Button>
        </div>
      ) : null}
      {can.assign && of.day.steps.length > 0 ? (
        <p className="today-hint">{t("dashboard.day.dragHint")}</p>
      ) : null}
    </section>
  );
}
