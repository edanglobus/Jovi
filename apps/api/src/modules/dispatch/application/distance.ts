// Straight-line (haversine) distance from the phone to the job (B62). No Maps call: ADR 0019
// allows Places only, so driving distance is out.

export interface Point {
  lat: number;
  lng: number;
}

/** Mean earth radius in miles. */
const EARTH_RADIUS_MILES = 3958.8;

const radians = (degrees: number) => (degrees * Math.PI) / 180;

/** Coarse 0.5 mi steps: many calls from made-up points must not pin down the customer's door. */
const MILES_STEP = 0.5;

/** Miles between two points, the short way round, rounded to 0.5 mi. */
export function milesBetween(from: Point, to: Point): number {
  const dLat = radians(to.lat - from.lat);
  const dLng = radians(to.lng - from.lng);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(radians(from.lat)) * Math.cos(radians(to.lat)) * Math.sin(dLng / 2) ** 2;
  const miles = 2 * EARTH_RADIUS_MILES * Math.asin(Math.min(1, Math.sqrt(a)));
  return Math.round(miles / MILES_STEP) * MILES_STEP;
}
