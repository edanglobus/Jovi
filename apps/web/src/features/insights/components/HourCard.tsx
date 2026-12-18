// By hour (B247, design 212:10779): jobs per start hour, the busiest in accent.
import type { MonthBreakdowns } from "@jovi/shared";
import { t } from "../../../i18n";
import { hourCard } from "../breakdowns";
import { BreakdownCard, ColumnChart } from "./BreakdownCard";

export function HourCard({ lines }: { lines: MonthBreakdowns["byHour"] }) {
  const card = hourCard(lines);
  return (
    <BreakdownCard title={t("insights.byHour")} subtitle={card.subtitle}>
      <ColumnChart columns={card.columns} />
    </BreakdownCard>
  );
}
