// The point a business's address suggestions are measured from (B626). Asked on every pause in the
// typing, so the answer is kept for a while; a business moves its area slowly.
import { randomUUID } from "node:crypto";
import type { AddressFinder, AddressSearchBy, Point, UsualAreas } from "./ports";

const KEEP_MS = 10 * 60_000;
const MAX_KEPT = 1_000;
/** Only the order waits on this: a slow lookup answers the next ask instead. */
const MAX_WAIT_MS = 1_500;

interface Deps {
  addresses: AddressFinder;
  areas: UsualAreas;
  now?: () => number;
  maxWaitMs?: number;
}

/** null: nothing is known of where it works, or it could not be found; suggestions still come. */
export type NearPoint = (userId: string, businessId: string) => Promise<Point | null>;

export function createNearPoint({
  addresses,
  areas,
  now = Date.now,
  maxWaitMs = MAX_WAIT_MS,
}: Deps): NearPoint {
  const kept = new Map<string, { until: number; point: Promise<Point | null> }>();

  /**
   * One paid search of the business (B678), only for a business with no picked address yet. A
   * failure is null and kept like an answer: each new lookup may count one more search.
   */
  async function pointOf(by: AddressSearchBy, text: string): Promise<Point | null> {
    const sessionToken = randomUUID();
    const found = await addresses.suggest(by, { text: text.slice(0, 200), sessionToken });
    const placeId = found.ok ? found.value[0]?.placeId : undefined;
    if (placeId === undefined) return null;
    const place = await addresses.resolve(by, { placeId, sessionToken });
    return place.ok && place.value ? { lat: place.value.lat, lng: place.value.lng } : null;
  }

  async function read(userId: string, businessId: string): Promise<Point | null> {
    const { point, text } = await areas.of(userId, businessId);
    if (point || text === null) return point;
    return pointOf({ userId, businessId }, text).catch(() => null);
  }

  function find(userId: string, businessId: string): Promise<Point | null> {
    const held = kept.get(businessId);
    if (held && held.until > now()) return held.point;
    if (kept.size >= MAX_KEPT) kept.clear();
    // Only an order is lost with it, so a failed read never stops the suggestions. It cost
    // nothing, so the next ask reads again.
    const point = read(userId, businessId).catch(() => {
      kept.delete(businessId);
      return null;
    });
    kept.set(businessId, { until: now() + KEEP_MS, point });
    return point;
  }

  return async (userId, businessId) => {
    let timer: NodeJS.Timeout | undefined;
    const tooLong = new Promise<null>((resolve) => {
      timer = setTimeout(() => resolve(null), maxWaitMs);
    });
    try {
      return await Promise.race([find(userId, businessId), tooLong]);
    } finally {
      clearTimeout(timer);
    }
  };
}
