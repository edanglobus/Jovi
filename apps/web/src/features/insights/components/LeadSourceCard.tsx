// By lead source (B247, design 212:10779): amount per source, a bar under each.
import type { MonthBreakdowns } from "@jovi/shared";
import { t } from "../../../i18n";
import { leadSourceCard } from "../breakdowns";
import { BarRows, BreakdownCard } from "./BreakdownCard";

export function LeadSourceCard({ lines }: { lines: MonthBreakdowns["byLeadSource"] }) {
  const card = leadSourceCard(lines);
  return (
    <BreakdownCard title={t("insights.byLeadSource")} subtitle={card.subtitle}>
      <BarRows rows={card.rows} />
    </BreakdownCard>
  );
}
