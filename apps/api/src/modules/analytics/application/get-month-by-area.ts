// One month by area (B242). The database decides the lines, their order and the scope.
import type { MonthByArea } from "@jovi/shared";
import type { MonthByAreaRepo } from "./ports";

export const getMonthByArea =
  ({ areas }: { areas: MonthByAreaRepo }) =>
  (userId: string, businessId: string, month: string | null): Promise<MonthByArea> =>
    areas.read(userId, businessId, month);
