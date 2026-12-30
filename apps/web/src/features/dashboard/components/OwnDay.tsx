// The day by the hour beside the jobs, for a business of one (B904, design/v4/servlex-look/15-web-owner-alone.webp).
import { businessTimeToUtc, nowLine } from "@jovi/shared";
import { Button, DayHours } from "@jovi/ui/web";
import { t } from "../../../i18n";
import { hourLabel, type NewJobSlot, useOpenNewJob } from "../../ui";
import type { ScheduleView } from "../dashboard";
import { type DayOfBoard, ownFreeHours, ownFreeWords, ownHours, shownHours } from "../day-look";
import { timeOf } from "../today";

export function OwnDay({
  of,
  schedule,
  onOpenJob,
  slotFor,
  canAdd,
  onRetry,
}: {
  of: DayOfBoard;
  schedule: ScheduleView;
  onOpenJob: (jobId: string) => void;
  /** Whose job a press on a free hour starts. */
  slotFor: Omit<NewJobSlot, "scheduledAt">;
  canAdd: boolean;
  onRetry: () => void;
}) {
  const { board, now } = of;
  const calendar = schedule.show === "ready" ? schedule.calendar : null;
  const { from, to } = shownHours(of, calendar);
  const openNewJob = useOpenNewJob();
  const free = calendar && canAdd && openNewJob ? ownFreeHours(of, calendar, { from, to }) : [];
  const freeWords = calendar && ownFreeWords(of, calendar, { from, to });
  const label = t("dashboard.day.yours");
  return (
    <div className="today-side today-own">
      <header>
        <h2>{label}</h2>
        <span>{timeOf(now.toISOString(), board.timeZone)}</span>
      </header>
      {freeWords || free.length > 0 ? (
        <p className="today-free">
          {freeWords ? <strong>{freeWords}</strong> : null}
          {free.length > 0 ? <span>{t("dashboard.day.pressHour")}</span> : null}
        </p>
      ) : null}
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
          spots={free.map((spot) => ({
            ...spot,
            onPress: () => {
              const at = businessTimeToUtc(board.day, spot.startMinute, board.timeZone);
              openNewJob?.(undefined, { ...slotFor, scheduledAt: at.toISOString() });
            },
          }))}
        />
      )}
    </div>
  );
}
