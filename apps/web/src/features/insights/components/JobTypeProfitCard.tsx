// Profit by job type (design This month): at most 5 rows, each with its amount and bar.
import type { MonthBreakdowns } from "@jovi/shared";
import { t } from "../../../i18n";
import { jobTypeRows } from "../breakdowns";
import { BarRows, BreakdownCard } from "./BreakdownCard";

export function JobTypeProfitCard({
  lines,
}: {
  lines: NonNullable<MonthBreakdowns["profitByJobType"]>;
}) {
  return (
    <BreakdownCard title={t("insights.byJobType")} subtitle={t("insights.byJobTypeSubtitle")}>
      <BarRows rows={jobTypeRows(lines)} />
    </BreakdownCard>
  );
}
