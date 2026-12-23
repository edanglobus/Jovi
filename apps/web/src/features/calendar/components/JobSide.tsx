import { Button, Drawer, EmptyState } from "@jovi/ui/web";
import { t } from "../../../i18n";
import { JobPanel } from "../../jobs";
import { LoadingState } from "../../ui";
import { jobName } from "../blocks";
import type { CalendarJobView } from "../hooks/use-calendar-job";

/** The pressed job beside the calendar: the jobs panel, and until its row is read its name. */
export function JobSide({ view, timeZone }: { view: CalendarJobView; timeZone: string }) {
  const { job, panel, isError, onClose, onRetry, returnTo } = view;
  if (!job) return null;
  if (panel.openJob) {
    return <JobPanel view={panel} {...{ timeZone, returnTo, onClose }} />;
  }
  return (
    <Drawer
      open
      modal={false}
      subject={job.id}
      title={jobName(job)}
      closeLabel={t("ui.close")}
      returnTo={returnTo}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      {isError ? (
        <EmptyState title={t("calendar.assign.cantOpen")}>
          <Button size="sm" onClick={onRetry}>
            {t("ui.error.retry")}
          </Button>
        </EmptyState>
      ) : (
        <LoadingState label={t("jobs.detail.loading")} />
      )}
    </Drawer>
  );
}
