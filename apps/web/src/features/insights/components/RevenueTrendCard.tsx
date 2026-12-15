// 6-month revenue (design This month): bars by revenue against the highest, the asked month marked.
import type { MonthBreakdowns } from "@jovi/shared";
import { t } from "../../../i18n";
import { text } from "../../ui";
import { trendCard } from "../breakdowns";
import { BreakdownCard } from "./BreakdownCard";

const BARS_HEIGHT = 120;

export function RevenueTrendCard({ breakdowns }: { breakdowns: MonthBreakdowns }) {
  const card = trendCard(breakdowns);
  const columns = { display: "flex", gap: "var(--space-sm)" } as const;
  return (
    <BreakdownCard title={t("insights.trend")} subtitle={card.subtitle}>
      <div style={{ ...columns, alignItems: "flex-end", blockSize: BARS_HEIGHT }}>
        {card.bars.map((bar) => (
          <div
            key={bar.month}
            title={bar.amount}
            style={{
              flex: "1 1 0",
              blockSize: `${Math.round(bar.size * 100)}%`,
              borderRadius: "var(--radius-sm)",
              background: bar.current ? "var(--color-accent)" : "var(--color-soft)",
            }}
          />
        ))}
      </div>
      <div style={columns}>
        {card.bars.map((bar) => (
          <span
            key={bar.month}
            style={{
              ...text("caption"),
              flex: "1 1 0",
              textAlign: "center",
              color: bar.current ? "var(--color-ink)" : "var(--color-ink-muted)",
            }}
          >
            {bar.label}
          </span>
        ))}
      </div>
    </BreakdownCard>
  );
}
