// Postgres side of MonthBreakdownsRepo: analytics.month_breakdowns (migration 20261215113000).
import { getMonthBreakdowns } from "@jovi/shared";
import type { Db } from "../../../../platform/db";
import type { MonthBreakdownsRepo } from "../../application/ports";
import { camelKeys } from "./camel-keys";

export function createMonthBreakdownsRepo(db: Db): MonthBreakdownsRepo {
  return {
    read: (userId, businessId, month) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ answer: unknown }>(
          "select analytics.month_breakdowns($1, $2) as answer",
          [businessId, month],
        );
        // The contract's schema checks the answer: 6 months, known highlight kinds, uuids.
        return getMonthBreakdowns.response.schema.parse(camelKeys(row?.answer));
      }),
  };
}
