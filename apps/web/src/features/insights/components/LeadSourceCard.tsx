// By lead source (B247, design 212:10779): amount per source, a bar under each.
import type { MonthBreakdowns } from "@jovi/shared";
import { t } from "../../../i18n";
import { leadSourceCard } from "../breakdowns";
import { BarRows, BreakdownCard, type Drills } from "./BreakdownCard";

export function LeadSourceCard({
  lines,
  drills = {},
}: {
  lines: MonthBreakdowns["byLeadSource"];
  drills?: Drills;
}) {
  const card = leadSourceCard(lines);
  return (
    <BreakdownCard title={t("insights.byLeadSource")} subtitle={card.subtitle}>
      <BarRows rows={card.rows} drills={drills} />
    </BreakdownCard>
  );
}
