// Profit by job type (design This month): at most 5 rows, each with its amount and bar.
import type { MonthBreakdowns } from "@jovi/shared";
import { t } from "../../../i18n";
import { text } from "../../ui";
import { jobTypeRows } from "../breakdowns";
import { Bar, BreakdownCard, oneLine } from "./BreakdownCard";

export function JobTypeProfitCard({
  lines,
}: {
  lines: NonNullable<MonthBreakdowns["profitByJobType"]>;
}) {
  return (
    <BreakdownCard title={t("insights.byJobType")} subtitle={t("insights.byJobTypeSubtitle")}>
      {jobTypeRows(lines).map((row) => (
        <div key={row.name} style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: "var(--space-md)" }}>
            <span style={{ ...text("subhead"), ...oneLine, color: "var(--color-ink)" }}>
              {row.name}
            </span>
            <span style={{ ...text("headline"), ...oneLine, color: "var(--color-ink)" }}>
              {row.amount}
            </span>
          </div>
          <Bar size={row.size} />
        </div>
      ))}
    </BreakdownCard>
  );
}
