// The day by the hour beside the jobs, for a business of one (B904, design/v4/servlex-look/15-web-owner-alone.webp).
import { nowLine } from "@jovi/shared";
import { Button, DayHours } from "@jovi/ui/web";
import { t } from "../../../i18n";
import { hourLabel } from "../../calendar";
import type { ScheduleView } from "../dashboard";
import { type DayOfBoard, ownHours, shownHours } from "../day-look";
import { timeOf } from "../today";

export function OwnDay({
  of,
  schedule,
  onOpenJob,
  onRetry,
}: {
  of: DayOfBoard;
  schedule: ScheduleView;
  onOpenJob: (jobId: string) => void;
  onRetry: () => void;
}) {
  const { board, now } = of;
  const calendar = schedule.show === "ready" ? schedule.calendar : null;
  const { from, to } = shownHours(of, calendar);
  const label = t("dashboard.day.yours");
  return (
    <div className="today-side">
      <header>
        <h2>{label}</h2>
        <span>{timeOf(now.toISOString(), board.timeZone)}</span>
      </header>
      {schedule.show === "failed" ? (
        <div role="alert" className="today-note">
          <p>{t("dashboard.schedule.error")}</p>
          <Button variant="secondary" size="sm" onClick={onRetry}>
            {t("ui.error.retry")}
          </Button>
        </div>
      ) : (
        <DayHours
          label={label}
          fromHour={from}
          hours={Array.from({ length: to - from + 1 }, (_, index) => hourLabel(from + index))}
          nowMinute={nowLine(now, board.day, board.timeZone)}
          jobs={ownHours(of, calendar).map((job) => ({ ...job, onOpen: () => onOpenJob(job.id) }))}
        />
      )}
    </div>
  );
}
