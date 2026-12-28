import { Button, Drawer, EmptyState } from "@jovi/ui/web";
import { t } from "../../../i18n";
import { JobPanel } from "../../jobs";
import { LoadingState } from "../../ui";
import { jobName } from "../blocks";
import type { CalendarJobView } from "../hooks/use-calendar-job";

/** The pressed job beside the calendar: the jobs panel, and until its row is read its name (not of a refused job). */
export function JobSide({ view }: { view: CalendarJobView }) {
  const { job, timeZone, panel, isError, isRefused, onClose, onRetry, returnTo } = view;
  if (!job || !timeZone) return null;
  if (panel.openJob) {
    return <JobPanel view={panel} {...{ timeZone, returnTo, onClose }} />;
  }
  return (
    <Drawer
      open
      modal={false}
      isGrouped={panel.isNewLook}
      subject={job.id}
      title={isRefused ? t("jobs.linked.failed") : jobName(job)}
      closeLabel={t("ui.close")}
      returnTo={returnTo}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      {isError ? (
        <EmptyState title={t(isRefused ? "jobs.linked.failedBody" : "calendar.assign.cantOpen")}>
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
