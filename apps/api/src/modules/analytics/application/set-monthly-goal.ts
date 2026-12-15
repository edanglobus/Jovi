// A tech's personal monthly goal (B159). The database checks membership and the range.
import type { MonthlyGoalRepo } from "./ports";

/** The goal stored, or null when the caller is not an active member of the business. */
export const setMonthlyGoal =
  ({ goals }: { goals: MonthlyGoalRepo }) =>
  (userId: string, businessId: string, goalCents: number): Promise<number | null> =>
    goals.set(userId, businessId, goalCents);
