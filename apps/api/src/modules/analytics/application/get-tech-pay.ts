// Each tech's pay for one month (B235). The database decides the lines, their order and the total.
import type { TechPay } from "@jovi/shared";
import type { TechPayRepo } from "./ports";

/** null when the caller is not in the business (checked live). */
export const getTechPay =
  ({ techPay }: { techPay: TechPayRepo }) =>
  (userId: string, businessId: string, month: string | null): Promise<TechPay | null> =>
    techPay.read(userId, businessId, month);
