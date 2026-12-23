// Insights of a business with fewer than 10 jobs ever (B460, B560, design/v4/empty-states/web-insights.png):
// its jobs, how many to go, and the cards to come as outlines.
import type { OwnerInsights } from "@jovi/shared";
import { BarList, Button, ChartCard, OutlineChart, ProgressBar } from "@jovi/ui/web";
import { t } from "../../../i18n";
import { text } from "../../ui";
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
  const { kept, jobs, next } = firstJobsCards(first, timeZone, new Date());
  return (
    <>
      <CardsRow minWidth={300}>
        <ChartCard tint {...kept}>
          {jobs ? null : <OutlineChart look="line" />}
        </ChartCard>
        {jobs ? (
          <ChartCard {...jobs.head}>
            <BarList rows={jobs.rows} lineBelow />
          </ChartCard>
        ) : null}
        <ChartCard topic={next.topic} title={next.title}>
          <ProgressBar steps label={next.title} value={next.done} max={next.of} />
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
      <CardsRow minWidth={300}>
        <ChartCard topic={t("insights.jobTypes")} title={t("insights.jobTypesToCome")}>
          <OutlineChart look="bars" />
        </ChartCard>
        <ChartCard topic={t("insights.yourTechs")} title={t("insights.techsToCome")}>
          <OutlineChart look="bars" />
        </ChartCard>
        <ChartCard topic={t("insights.whenNeeded")} title={t("insights.hoursToCome")}>
          <OutlineChart look="grid" />
        </ChartCard>
      </CardsRow>
    </>
  );
}
