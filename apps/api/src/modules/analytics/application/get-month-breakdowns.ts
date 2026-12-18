// One month broken down (B191). The database decides the numbers, the scope and the highlights.
import type { MonthBreakdowns } from "@jovi/shared";
import type { MonthBreakdownsRepo } from "./ports";

export const getMonthBreakdowns =
  ({ breakdowns }: { breakdowns: MonthBreakdownsRepo }) =>
  (userId: string, businessId: string, month: string | null): Promise<MonthBreakdowns> =>
    breakdowns.read(userId, businessId, month);
