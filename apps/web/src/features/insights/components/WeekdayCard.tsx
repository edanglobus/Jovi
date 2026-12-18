// By weekday (B247, design 212:10779): Mon to Sun by revenue, the top day in accent.
import type { MonthBreakdowns } from "@jovi/shared";
import { t } from "../../../i18n";
import { weekdayCard } from "../breakdowns";
import { BreakdownCard, ColumnChart, type Drills } from "./BreakdownCard";

export function WeekdayCard({
  lines,
  drills = {},
}: {
  lines: MonthBreakdowns["byWeekday"];
  drills?: Drills;
}) {
  const card = weekdayCard(lines);
  return (
    <BreakdownCard title={t("insights.byWeekday")} subtitle={card.subtitle}>
      <ColumnChart columns={card.columns} drills={drills} />
    </BreakdownCard>
  );
}
