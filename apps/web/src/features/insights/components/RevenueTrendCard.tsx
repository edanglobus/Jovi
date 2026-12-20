// 6-month revenue (design This month): bars by revenue against the highest, the asked month marked.
// B266: each bar opens that month's done jobs.
import type { MonthBreakdowns } from "@jovi/shared";
import { t } from "../../../i18n";
import { trendCard } from "../breakdowns";
import { BreakdownCard, ColumnBar, type Drills } from "./BreakdownCard";

export function RevenueTrendCard({
  breakdowns,
  drills = {},
}: {
  breakdowns: MonthBreakdowns;
  drills?: Drills;
}) {
  const card = trendCard(breakdowns);
  return (
    <BreakdownCard title={t("insights.trend")} subtitle={card.subtitle}>
      <div style={{ display: "flex", gap: "var(--space-sm)" }}>
        {card.bars.map((bar) => (
          <ColumnBar
            key={bar.month}
            drill={drills[bar.month]}
            title={bar.amount}
            size={bar.size}
            accent={bar.current}
            label={bar.label}
          />
        ))}
      </div>
    </BreakdownCard>
  );
}
