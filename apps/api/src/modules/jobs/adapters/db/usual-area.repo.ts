// Postgres side of UsualAreas: jobs.usual_area (migration 20261225220000, B626).
import { z } from "zod";
import type { Db } from "../../../../platform/db";
import type { UsualAreas } from "../../application/ports";

const areaAnswer = z.object({
  lat: z.number().nullable(),
  lng: z.number().nullable(),
  text: z.string().nullable(),
});

export function createUsualAreas(db: Db): UsualAreas {
  return {
    of: (userId, businessId) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ area: unknown }>("select jobs.usual_area($1) as area", [
          businessId,
        ]);
        const { lat, lng, text } = areaAnswer.parse(row?.area);
        return { point: lat !== null && lng !== null ? { lat, lng } : null, text };
      }),
  };
}
