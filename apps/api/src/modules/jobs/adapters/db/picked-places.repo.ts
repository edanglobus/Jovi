// Postgres side of PickedPlaces: jobs.remember_pick and jobs.picked_place (migration
// 20261219150000, B226).
import type { AddressPlace } from "@jovi/shared";
import { z } from "zod";
import type { Db } from "../../../../platform/db";
import type { PickedPlaces } from "../../application/ports";

const pickAnswer = z
  .object({
    city: z.string().nullable(),
    postal_code: z.string().nullable(),
    lat: z.number(),
    lng: z.number(),
  })
  .transform(
    (p): AddressPlace => ({ city: p.city, postalCode: p.postal_code, lat: p.lat, lng: p.lng }),
  )
  .nullable();

export function createPickedPlaces(db: Db): PickedPlaces {
  return {
    remember: (userId, businessId, placeId, place) =>
      db.asCaller(userId, async (query) => {
        // Sent as text: a string bound to a jsonb param is read as one JSON string, not an object.
        await query("select jobs.remember_pick($1, $2, $3::text::jsonb)", [
          businessId,
          placeId,
          JSON.stringify({
            city: place.city,
            postal_code: place.postalCode,
            lat: place.lat,
            lng: place.lng,
          }),
        ]);
      }),
    find: (userId, businessId, placeId) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ pick: unknown }>("select jobs.picked_place($1, $2) as pick", [
          businessId,
          placeId,
        ]);
        return pickAnswer.parse(row?.pick ?? null);
      }),
  };
}
