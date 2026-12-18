// By payment method (B247, design 212:10779): share and amount per method, a bar under each.
import type { MonthBreakdowns } from "@jovi/shared";
import { t } from "../../../i18n";
import { paymentCard } from "../breakdowns";
import { BarRows, BreakdownCard, type Drills } from "./BreakdownCard";

export function PaymentMethodCard({
  lines,
  drills = {},
}: {
  lines: MonthBreakdowns["byPaymentMethod"];
  drills?: Drills;
}) {
  const card = paymentCard(lines);
  return (
    <BreakdownCard title={t("insights.byPaymentMethod")} subtitle={card.subtitle}>
      <BarRows rows={card.rows} drills={drills} />
    </BreakdownCard>
  );
}
