// This month's breakdowns below the tiles (B191, design reports-and-payroll This month, states
// from 07): the three cards, their skeletons or the failed line. The Highlights row sits above.
import type { MonthBreakdowns } from "@jovi/shared";
import type { BreakdownsView } from "../breakdowns";
import { BreakdownsError, BreakdownsLoading, cardsRow } from "../components/BreakdownCard";
import { JobTypeProfitCard } from "../components/JobTypeProfitCard";
import { RevenueTrendCard } from "../components/RevenueTrendCard";
import { TechRevenueCard } from "../components/TechRevenueCard";

export type BreakdownsProps = {
  /** The month's breakdowns (B191); none while they load, fail or the month is empty. */
  breakdowns?: MonthBreakdowns | undefined;
  breakdownsView?: BreakdownsView;
  onRetryBreakdowns?: () => void;
};

/** Below the tiles: the three breakdown cards, their skeletons or the failed line. */
export function BreakdownCards({
  breakdowns,
  breakdownsView = "none",
  onRetryBreakdowns = () => undefined,
}: BreakdownsProps) {
  if (breakdownsView === "loading") return <BreakdownsLoading />;
  if (breakdownsView === "error") return <BreakdownsError onRetry={onRetryBreakdowns} />;
  if (breakdownsView !== "ready" || !breakdowns) return null;
  return (
    <div style={cardsRow}>
      <RevenueTrendCard breakdowns={breakdowns} />
      {breakdowns.profitByJobType ? <JobTypeProfitCard lines={breakdowns.profitByJobType} /> : null}
      <TechRevenueCard lines={breakdowns.byTech} />
    </div>
  );
}
