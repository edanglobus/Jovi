// This month's breakdowns below the numbers (B191, B247, v4 B440): seven chart cards, their
// skeletons or the failed line. The Highlights card sits above.
import type { MonthBreakdowns } from "@jovi/shared";
import { BarList, Button, Card, ChartCard, ColumnChart } from "@jovi/ui/web";
import { t } from "../../../i18n";
import { AppLink, text } from "../../ui";
import {
  type BarRow,
  type BreakdownsView,
  type Column,
  hourCard,
  jobTypeRows,
  leadSourceCard,
  paymentCard,
  techRows,
  trendCard,
  weekdayCard,
} from "../breakdowns";
import { CardsLoading, CardsRow } from "../components/CardsRow";
import { type Drills, drillTargets } from "../drill-links";

export type BreakdownsProps = {
  /** The month's breakdowns (B191); none while they load, fail or the month is empty. */
  breakdowns?: MonthBreakdowns | undefined;
  breakdownsView?: BreakdownsView;
  onRetryBreakdowns?: () => void;
};

/** The charts give it each bar's own href. */
const link = <AppLink href="">{null}</AppLink>;

/** B266: the bar's link to its jobs; a key with none ("Not set", no tech) stays plain. */
const linkOf = (key: string, drills: Drills) => {
  const drill = drills[key];
  return drill ? { href: drill.href, name: drill.label } : {};
};

type CardProps = { title: string; subtitle: string | null; drills: Drills };

function BarCard({ title, subtitle, drills, rows }: CardProps & { rows: BarRow[] }) {
  return (
    <ChartCard title={title} line={subtitle}>
      <BarList
        rows={rows.map(({ key, name, jobs, amount, size }) => ({
          id: key,
          label: name,
          // Only a person's row has a line, and their avatar.
          ...(jobs !== undefined && { line: jobs, avatar: name }),
          value: amount,
          size,
          ...linkOf(key, drills),
        }))}
        render={link}
      />
    </ChartCard>
  );
}

function ColumnCard({ title, subtitle, drills, columns }: CardProps & { columns: Column[] }) {
  return (
    <ChartCard title={title} line={subtitle}>
      <ColumnChart
        columns={columns.map(({ key, ...column }) => ({
          id: key,
          ...column,
          ...linkOf(key, drills),
        }))}
        render={link}
      />
    </ChartCard>
  );
}

/** Failed while the month loaded: one line with Try again in place of the cards. */
function BreakdownsError({ onRetry }: { onRetry: () => void }) {
  return (
    <Card>
      <div style={{ display: "flex", alignItems: "center", gap: "var(--space-md)" }}>
        <p style={{ ...text("subhead"), margin: 0, flex: 1, color: "var(--color-ink-muted)" }}>
          {t("insights.breakdownsError")}
        </p>
        <Button variant="secondary" onClick={onRetry}>
          {t("ui.error.retry")}
        </Button>
      </div>
    </Card>
  );
}

/** Below the numbers: the breakdown cards in three rows, their skeletons or the failed line. */
export function BreakdownCards({
  breakdowns,
  breakdownsView = "none",
  onRetryBreakdowns = () => undefined,
}: BreakdownsProps) {
  if (breakdownsView === "loading") return <CardsLoading kind="card" count={3} blockSize={240} />;
  if (breakdownsView === "error") return <BreakdownsError onRetry={onRetryBreakdowns} />;
  if (breakdownsView !== "ready" || !breakdowns) return null;
  const drills = drillTargets(breakdowns);
  const trend = trendCard(breakdowns);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-xl)" }}>
      <CardsRow>
        <ColumnCard
          title={t("insights.trend")}
          subtitle={trend.subtitle}
          drills={drills.trend}
          columns={trend.bars.map((bar) => ({
            key: bar.month,
            label: bar.label,
            title: bar.amount,
            size: bar.size,
            top: bar.current,
          }))}
        />
        {breakdowns.profitByJobType ? (
          <BarCard
            title={t("insights.byJobType")}
            subtitle={t("insights.byJobTypeSubtitle")}
            drills={drills.jobTypes}
            rows={jobTypeRows(breakdowns.profitByJobType)}
          />
        ) : null}
        <BarCard
          title={t("insights.byTech")}
          subtitle={t("insights.byTechSubtitle")}
          drills={drills.techs}
          rows={techRows(breakdowns.byTech)}
        />
      </CardsRow>
      <CardsRow>
        <BarCard
          title={t("insights.byPaymentMethod")}
          drills={drills.payments}
          {...paymentCard(breakdowns.byPaymentMethod)}
        />
        <BarCard
          title={t("insights.byLeadSource")}
          drills={drills.sources}
          {...leadSourceCard(breakdowns.byLeadSource)}
        />
      </CardsRow>
      <CardsRow>
        <ColumnCard
          title={t("insights.byWeekday")}
          drills={drills.weekdays}
          {...weekdayCard(breakdowns.byWeekday)}
        />
        <ColumnCard
          title={t("insights.byHour")}
          drills={drills.hours}
          {...hourCard(breakdowns.byHour)}
        />
      </CardsRow>
    </div>
  );
}
