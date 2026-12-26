// The business time zone every screen that shows dates reads (B164 route, B222 freshness).
// Undefined while loading or after a 404: callers fall back to the phone's zone, else UTC.
import { useQueries, useQuery } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { ApiFailure, api, valueOrThrow } from "../../auth";
import { businessTimeZoneOptions, rereadOnFront, ZONE_ROUTE, zoneToShow } from "../time-zone";
import { useAppActive } from "./use-app-active";

/** The zone's own read, for a page that waits for it and has a Try again. */
export const businessTimeZoneQuery = (businessId: string) => ({
  ...businessTimeZoneOptions(businessId),
  queryFn: async () =>
    valueOrThrow(await api.call(ZONE_ROUTE, { params: { businessId } })).timeZone,
});

const zoneOf = ({ data, error }: { data: string | undefined; error: Error | null }) =>
  zoneToShow({ data, errorCode: error instanceof ApiFailure ? error.code : null });

function useOnFront(read: () => void) {
  const active = useAppActive();
  const wasActive = useRef(active);
  const latest = useRef(read);
  latest.current = read;
  useEffect(() => {
    if (rereadOnFront({ wasActive: wasActive.current, active })) latest.current();
    wasActive.current = active;
  }, [active]);
}

export function useBusinessTimeZone(businessId: string): string | undefined {
  const zone = useQuery(businessTimeZoneQuery(businessId));
  useOnFront(() => void zone.refetch());
  return zoneOf(zone);
}

/** The zones of a list over several businesses, by business id; each id once. */
export function useBusinessTimeZones(
  businessIds: readonly string[],
): Record<string, string | undefined> {
  const zones = useQueries({ queries: businessIds.map(businessTimeZoneQuery) });
  useOnFront(() => {
    for (const zone of zones) void zone.refetch();
  });
  return Object.fromEntries(businessIds.map((id, i) => [id, zones[i] && zoneOf(zones[i])]));
}
