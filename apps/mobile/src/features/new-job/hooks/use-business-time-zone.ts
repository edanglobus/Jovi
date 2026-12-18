// The business time zone for the When picker. No route answers it to job.create callers yet, so
// it reads getBoard (only the owner creates jobs in V0, and holds job.view_all; issue #168).
// Own key: the board's polling is not wanted here. Never held as fresh, and read again when the
// app comes to the front (B222). Specs: 2026-12-14-2355-schedule-time, 2026-12-15-2015-time-zone-refresh
import { getBoard } from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { api, valueOrThrow } from "../../auth";
import { useAppActive } from "../../shell";
import { newJobZoneOptions, newJobZoneRereads } from "../zone-read";

export function useBusinessTimeZone(businessId: string) {
  const zone = useQuery({
    ...newJobZoneOptions(businessId),
    queryFn: async () => valueOrThrow(await api.call(getBoard, { query: { businessId } })).timeZone,
  });
  const active = useAppActive();
  const wasActive = useRef(active);
  const { refetch } = zone;
  useEffect(() => {
    if (newJobZoneRereads({ wasActive: wasActive.current, active })) void refetch();
    wasActive.current = active;
  }, [active, refetch]);
  return zone;
}
