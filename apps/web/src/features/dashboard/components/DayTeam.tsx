// The team's day beside the jobs (B904): where each one is, and their jobs along the hours. A job dropped on a
// name goes to them; the same can be done from the job's row, with keys too.
import type { Calendar } from "@jovi/shared";
import { Button, TeamDay } from "@jovi/ui/web";
import { type DragEvent, useState } from "react";
import { t } from "../../../i18n";
import { hourLabel } from "../../calendar";
import type { ScheduleView } from "../dashboard";
import { type DayOfBoard, type DayRow, nowPercent, shownHours, teamRows } from "../day-look";
import type { GiveTo } from "../hooks/use-give-job";
import { timeOf } from "../today";

export function DayTeam({
  of,
  schedule,
  dragged,
  onDrop,
  onRetry,
}: {
  of: DayOfBoard;
  schedule: ScheduleView;
  /** The row that is held now. */
  dragged: DayRow | null;
  onDrop: (to: GiveTo) => void;
  onRetry: () => void;
}) {
  const [overId, setOverId] = useState<string | null>(null);
  const { board, now, can } = of;
  const calendar: Calendar | null = schedule.show === "ready" ? schedule.calendar : null;
  const hours = shownHours(of, calendar);
  const rows = teamRows(of, calendar, hours);
  const middle = Math.round((hours.from + hours.to) / 2);
  const dropOn = (id: string, name: string) =>
    dragged && dragged.job.techId !== id
      ? {
          // Without this the browser refuses the drop.
          onDragOver: (event: DragEvent) => event.preventDefault(),
          onDragEnter: () => setOverId(id),
          onDragLeave: (event: DragEvent) => {
            // Going over a word of the same card is not leaving it.
            const isInside =
              event.relatedTarget instanceof Node &&
              event.currentTarget.contains(event.relatedTarget);
            if (!isInside) setOverId(null);
          },
          onDrop: (event: DragEvent) => {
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
            now={nowPercent(of, hours)}
            isOver={isOver}
            {...dropOn(id, name)}
          />
        );
      })}
      <div aria-hidden="true" className="today-hours">
        {[hours.from, middle, hours.to].map((hour) => (
          <span key={hour}>{hourLabel(hour)}</span>
        ))}
      </div>
      {schedule.show === "failed" ? (
        <div role="alert" className="today-note">
          <p>{t("dashboard.day.teamFailed")}</p>
          <Button variant="secondary" size="sm" onClick={onRetry}>
            {t("ui.error.retry")}
          </Button>
        </div>
      ) : null}
      {can.assign ? <p className="today-hint">{t("dashboard.day.dragHint")}</p> : null}
    </section>
  );
}
