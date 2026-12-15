// Postgres side of TimeZoneRepo: analytics.business_time_zone (migration 20261215053200).
import { z } from "zod";
import type { Db } from "../../../../platform/db";
import type { TimeZoneRepo } from "../../application/ports";

const zoneRow = z.object({ time_zone: z.string().nullable() });

export function createTimeZoneRepo(db: Db): TimeZoneRepo {
  return {
    read: (userId, businessId) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query("select analytics.business_time_zone($1) as time_zone", [
          businessId,
        ]);
        return zoneRow.parse(row).time_zone;
      }),
  };
}
