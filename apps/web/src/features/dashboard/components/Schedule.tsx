import type { Board } from "@jovi/shared";
import { Badge, Button, ButtonLink, GroupCard, ListRow } from "@jovi/ui/web";
import { t } from "../../../i18n";
import { AppLink } from "../../ui";
import type { ScheduleView } from "../dashboard";
import { scheduleRows } from "../today";

/** The day's jobs by start. Rows are read-only; its own read, so its own loading and error. */
export function Schedule({
  board,
  schedule,
  onRetry,
}: {
  board: Board;
  schedule: ScheduleView;
  onRetry: () => void;
}) {
  const label = t("dashboard.schedule.openCalendar");
  const rows = schedule.show === "ready" ? scheduleRows(schedule.calendar, board) : [];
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
      note={noteText(schedule, rows.length)}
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
          end={<Badge {...row.dot}>{row.status}</Badge>}
          amount={row.price}
        />
      ))}
    </GroupCard>
  );
}

function noteText(schedule: ScheduleView, rows: number): string | undefined {
  if (schedule.show === "loading") return t("ui.loading");
  return schedule.show === "ready" && rows === 0 ? t("dashboard.schedule.none") : undefined;
}
