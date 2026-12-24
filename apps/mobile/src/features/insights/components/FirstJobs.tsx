// A business with fewer than 10 jobs ever (B461, design/v4/insights/phone-insights-first-jobs.png and
// design/v4/empty-states/phone-insights.png). ../insights.ts says what shows.
import { BarList, Button, ChartCard, FormNote, OutlineChart, ProgressBar } from "@jovi/ui";
import { t } from "../../../i18n";
import type { FirstJobsBody } from "../insights";

export function FirstJobs({ body, onNewJob }: { body: FirstJobsBody; onNewJob: () => void }) {
  const { stale, kept, jobs, next, canAddJob } = body;
  return (
    <>
      {stale ? <FormNote announce>{stale}</FormNote> : null}
      <ChartCard tint topic={kept.topic} title={kept.title} line={kept.line}>
        {jobs ? null : <OutlineChart look="line" />}
      </ChartCard>
      {jobs ? (
        <ChartCard topic={jobs.topic} title={jobs.title}>
          <BarList rows={jobs.rows} />
        </ChartCard>
      ) : null}
      <ChartCard topic={next.topic} title={next.title}>
        <ProgressBar steps label={next.title} value={next.done} max={next.of} />
        <FormNote>{next.body}</FormNote>
      </ChartCard>
      {canAddJob ? (
        <Button icon="plus" onPress={onNewJob}>
          {t("newJob.open")}
        </Button>
      ) : null}
      {jobs ? null : (
        <ChartCard topic={t("insights.jobTypes")} title={t("insights.jobTypesToCome")}>
          <OutlineChart look="bars" />
        </ChartCard>
      )}
    </>
  );
}
