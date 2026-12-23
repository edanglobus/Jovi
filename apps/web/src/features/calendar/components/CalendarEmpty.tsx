import { Button, EmptyState } from "@jovi/ui/web";
import { t } from "../../../i18n";
import { useOpenNewJob } from "../../ui";
import type { CalendarView } from "../calendar";

/** No jobs that day or week: New job, and from another week the way back to this one. */
export function CalendarEmpty({
  view,
  isNow,
  canCreate,
  onToday,
}: {
  view: CalendarView;
  /** The shown day or week holds today. */
  isNow: boolean;
  canCreate: boolean;
  onToday: () => void;
}) {
  const openNewJob = useOpenNewJob();
  const title =
    view === "week"
      ? t(isNow ? "calendar.empty.thisWeek" : "calendar.empty.week")
      : t(isNow ? "calendar.empty.today" : "calendar.empty.day");
  return (
    <EmptyState icon="calendar" title={title} body={t("calendar.emptyBody")}>
      {view === "week" && !isNow ? (
        <Button variant="secondary" onClick={onToday}>
          {t("calendar.thisWeek")}
        </Button>
      ) : null}
      {canCreate && openNewJob ? (
        <Button icon="plus" onClick={() => openNewJob()}>
          {t("calendar.newJob")}
        </Button>
      ) : null}
    </EmptyState>
  );
}
