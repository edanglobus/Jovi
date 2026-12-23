// Insights of a business with fewer than 10 jobs ever (B460): its jobs, how many to go, no charts.
// No web picture: it follows design v4 phone-insights-first-jobs.
import type { OwnerInsights } from "@jovi/shared";
import { BarList, Button, ChartCard, ProgressBar } from "@jovi/ui/web";
import { t } from "../../../i18n";
import { EmptyState, text } from "../../ui";
import { firstJobsCards } from "../owner";
import { CardsRow } from "./CardsRow";

export function FirstJobs({
  first,
  timeZone,
  onNewJob,
}: {
  first: NonNullable<OwnerInsights["firstJobs"]>;
  timeZone: string;
  /** Opens the shell's New job drawer; null without `job.create`. */
  onNewJob: (() => void) | null;
}) {
  if (first.jobsDone === 0) {
    return (
      <EmptyState
        icon="chart"
        title={t("insights.noJobsYet")}
        body={t("insights.noJobsYetBody")}
        {...(onNewJob && { action: { label: t("newJob.open"), onPress: onNewJob } })}
      />
    );
  }
  const { kept, jobs, next } = firstJobsCards(first, timeZone, new Date());
  return (
    <CardsRow minWidth={300}>
      <ChartCard tint {...kept} />
      <ChartCard {...jobs.head}>
        <BarList rows={jobs.rows} lineBelow />
      </ChartCard>
      <ChartCard topic={next.topic} title={next.title}>
        <ProgressBar label={next.title} value={next.done} max={next.of} />
        <p style={{ ...text("subhead"), margin: 0, color: "var(--color-ink-muted)" }}>
          {next.body}
        </p>
        {onNewJob ? (
          <div>
            <Button variant="secondary" icon="plus" onClick={onNewJob}>
              {t("newJob.open")}
            </Button>
          </div>
        ) : null}
      </ChartCard>
    </CardsRow>
  );
}
