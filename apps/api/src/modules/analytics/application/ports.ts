// What the analytics module needs from outside: the database's month numbers and goals.
import type { MonthInsights } from "@jovi/shared";

export interface MonthNumbersRepo {
  /** One month (null: the business's current month) and the month before. Not a member: 42501. */
  read(userId: string, businessId: string, month: string | null): Promise<MonthInsights>;
}

export interface MonthlyGoalRepo {
  /** Upserts the caller's goal; null when they are not an active member. */
  set(userId: string, businessId: string, goalCents: number): Promise<number | null>;
}
