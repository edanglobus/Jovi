// The business time zone every screen that shows dates reads (B164 route, B222 freshness).
// Undefined while loading or after a 404: callers fall back to the phone's zone, else UTC.
import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { ApiFailure, api, valueOrThrow } from "../../auth";
import { businessTimeZoneOptions, rereadOnFront, ZONE_ROUTE, zoneToShow } from "../time-zone";
import { useAppActive } from "./use-app-active";

export function useBusinessTimeZone(businessId: string): string | undefined {
  const zone = useQuery({
    ...businessTimeZoneOptions(businessId),
    queryFn: async () =>
      valueOrThrow(await api.call(ZONE_ROUTE, { params: { businessId } })).timeZone,
  });
  const active = useAppActive();
  const wasActive = useRef(active);
  const { refetch } = zone;
  useEffect(() => {
    if (rereadOnFront({ wasActive: wasActive.current, active })) void refetch();
    wasActive.current = active;
  }, [active, refetch]);
  const errorCode = zone.error instanceof ApiFailure ? zone.error.code : null;
  return zoneToShow({ data: zone.data, errorCode });
}
