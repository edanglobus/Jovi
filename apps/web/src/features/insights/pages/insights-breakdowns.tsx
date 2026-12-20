// This month's breakdowns below the tiles (B191, design reports-and-payroll This month, states
// from 07): the cards, their skeletons or the failed line. The Highlights row sits above. B247
// adds payment method and lead source, then weekday and hour (design 212:10779).
import type { MonthBreakdowns } from "@jovi/shared";
import type { BreakdownsView } from "../breakdowns";
import { BreakdownsError, BreakdownsLoading, cardsRow } from "../components/BreakdownCard";
import { HourCard } from "../components/HourCard";
import { JobTypeProfitCard } from "../components/JobTypeProfitCard";
import { LeadSourceCard } from "../components/LeadSourceCard";
import { PaymentMethodCard } from "../components/PaymentMethodCard";
import { RevenueTrendCard } from "../components/RevenueTrendCard";
import { TechRevenueCard } from "../components/TechRevenueCard";
import { WeekdayCard } from "../components/WeekdayCard";
import { drillTargets } from "../drill-links";

export type BreakdownsProps = {
  /** The month's breakdowns (B191); none while they load, fail or the month is empty. */
  breakdowns?: MonthBreakdowns | undefined;
  breakdownsView?: BreakdownsView;
  onRetryBreakdowns?: () => void;
};

/** Below the tiles: the breakdown cards in three rows, their skeletons or the failed line. */
export function BreakdownCards({
  breakdowns,
  breakdownsView = "none",
  onRetryBreakdowns = () => undefined,
}: BreakdownsProps) {
  if (breakdownsView === "loading") return <BreakdownsLoading />;
  if (breakdownsView === "error") return <BreakdownsError onRetry={onRetryBreakdowns} />;
  if (breakdownsView !== "ready" || !breakdowns) return null;
  // B266: each bar, row and column with a value opens the jobs list filtered to it.
  const drills = drillTargets(breakdowns);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-lg)" }}>
      <div style={cardsRow}>
        <RevenueTrendCard breakdowns={breakdowns} drills={drills.trend} />
        {breakdowns.profitByJobType ? (
          <JobTypeProfitCard lines={breakdowns.profitByJobType} drills={drills.jobTypes} />
        ) : null}
        <TechRevenueCard lines={breakdowns.byTech} drills={drills.techs} />
      </div>
      <div style={cardsRow}>
        <PaymentMethodCard lines={breakdowns.byPaymentMethod} drills={drills.payments} />
        <LeadSourceCard lines={breakdowns.byLeadSource} drills={drills.sources} />
      </div>
      <div style={cardsRow}>
        <WeekdayCard lines={breakdowns.byWeekday} drills={drills.weekdays} />
        <HourCard lines={breakdowns.byHour} drills={drills.hours} />
      </div>
    </div>
  );
}
