// By hour (B247, design 212:10779): jobs per start hour, the busiest in accent.
import type { MonthBreakdowns } from "@jovi/shared";
import { t } from "../../../i18n";
import { hourCard } from "../breakdowns";
import { BreakdownCard, ColumnChart, type Drills } from "./BreakdownCard";

export function HourCard({
  lines,
  drills = {},
}: {
  lines: MonthBreakdowns["byHour"];
  drills?: Drills;
}) {
  const card = hourCard(lines);
  return (
    <BreakdownCard title={t("insights.byHour")} subtitle={card.subtitle}>
      <ColumnChart columns={card.columns} drills={drills} />
    </BreakdownCard>
  );
}
