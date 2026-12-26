// The maps integration as the identity BusinessPlaceSearch port (B295): a business search, and
// MapsUnavailable becomes a result, so the application never sees a vendor error.
import { type GooglePlace, oneLine } from "@jovi/shared";
import { type CountedMaps, MapsUnavailable } from "../../../../integrations/maps";
import type { BusinessPlaceSearch } from "../../application/ports";

// The B127 column check: a Place ID the database would refuse is never offered.
const placeIdPattern = /^[A-Za-z0-9_-]{1,255}$/;

export function createBusinessPlaceSearch(maps: CountedMaps): BusinessPlaceSearch {
  return {
    async suggest(by, { text, sessionToken }) {
      try {
        const found = await maps.suggest(by, { text, sessionToken, kind: "business" });
        const value: GooglePlace[] = found
          .filter((place) => placeIdPattern.test(place.placeId))
          .map((place) => ({
            placeId: place.placeId,
            // Cleaned after the cut, which can halve an emoji.
            name: oneLine(place.mainText.trim().slice(0, 200)),
            address: oneLine(place.secondaryText?.trim().slice(0, 300) ?? "") || null,
          }))
          .filter((place) => place.name !== "");
        return { ok: true, value };
      } catch (error) {
        if (error instanceof MapsUnavailable) return { ok: false, error: error.reason };
        throw error;
      }
    },
  };
}
