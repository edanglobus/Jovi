// Postgres side of MonthBreakdownsRepo: analytics.month_breakdowns (migration 20261215113000).
import { getMonthBreakdowns } from "@jovi/shared";
import type { Db } from "../../../../platform/db";
import type { MonthBreakdownsRepo } from "../../application/ports";

/** The database answers snake_case keys; the contract's names are the same words in camelCase. */
function camelKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(camelKeys);
  if (value === null || typeof value !== "object") return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, inner]) => [
      key.replace(/_([a-z])/g, (_, letter: string) => letter.toUpperCase()),
      camelKeys(inner),
    ]),
  );
}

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
