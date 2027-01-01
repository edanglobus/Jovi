// Insights of a business with fewer than 10 jobs ever (B460, B560, design/v4/empty-states/web-insights.png):
// its jobs, how many to go, and the cards to come as outlines.
import type { OwnerInsights } from "@jovi/shared";
import { BarList, Button, ChartCard, OutlineChart, ProgressBar } from "@jovi/ui/web";
import { t } from "../../../i18n";
import { useUserId } from "../../auth";
import { useIsNewLook } from "../../new-look";
import { text } from "../../ui";
import { firstJobsCards, firstMoney } from "../owner";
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
  const { kept, jobs, next } = firstJobsCards(first, timeZone, new Date(), useUserId());
  if (useIsNewLook())
    return (
      <CardsRow minWidth={300}>
        <KeptCard first={first} kept={kept} />
        {jobs ? (
          <ChartCard {...jobs.head}>
            <BarList rows={jobs.rows} lineBelow />
          </ChartCard>
        ) : null}
        <ChartCard topic={next.topic} title={next.title}>
          <ProgressBar steps label={next.title} value={next.done} max={next.of} />
          <p style={quiet}>{t("insights.thenYouSee", { count: next.of })}</p>
          <BarList rows={toCome()} lineBelow />
        </ChartCard>
      </CardsRow>
    );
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
          <p style={quiet}>{next.body}</p>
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

const quiet = { ...text("subhead"), margin: 0, color: "var(--color-ink-muted)" } as const;

/** New look (B959, picture 22): what comes at 10 jobs, as a short list. Gray shapes looked like a page that loads. */
const toCome = () => [
  { id: "types", label: t("insights.jobTypesToCome"), line: t("insights.typesLine"), value: "" },
  { id: "techs", label: t("insights.techsToCome"), line: t("insights.techsLine"), value: "" },
  { id: "hours", label: t("insights.hoursToCome"), line: t("insights.hoursLine"), value: "" },
];

/** Where the money of the first jobs went. */
function KeptCard({
  first,
  kept,
}: {
  first: NonNullable<OwnerInsights["firstJobs"]>;
  kept: ReturnType<typeof firstJobsCards>["kept"];
}) {
  const went = firstMoney(first);
  if (!went) return <ChartCard {...kept} isNumber />;
  return (
    <ChartCard {...kept} isNumber line={t("insights.fromJobs", { count: first.jobsDone })}>
      <ProgressBar label={t("insights.youKept")} value={went.kept} max={went.charged} />
      <BarList rows={went.rows} />
    </ChartCard>
  );
}
