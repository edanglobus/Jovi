// One month in numbers (B26). The database decides the numbers and the scope.
import type { MonthInsights } from "@jovi/shared";
import type { MonthNumbersRepo } from "./ports";

export const getMonthInsights =
  ({ months }: { months: MonthNumbersRepo }) =>
  (userId: string, businessId: string, month: string | null): Promise<MonthInsights> =>
    months.read(userId, businessId, month);
