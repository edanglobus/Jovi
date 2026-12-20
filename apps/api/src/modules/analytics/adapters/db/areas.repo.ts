// Postgres side of MonthByAreaRepo: analytics.month_by_area (migration 20261219093000).
import { getMonthByArea } from "@jovi/shared";
import type { Db } from "../../../../platform/db";
import type { MonthByAreaRepo } from "../../application/ports";
import { camelKeys } from "./camel-keys";

export function createMonthByAreaRepo(db: Db): MonthByAreaRepo {
  return {
    read: (userId, businessId, month) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ answer: unknown }>(
          "select analytics.month_by_area($1, $2) as answer",
          [businessId, month],
        );
        // The contract's schema checks the answer and drops any key it does not name.
        return getMonthByArea.response.schema.parse(camelKeys(row?.answer));
      }),
  };
}
