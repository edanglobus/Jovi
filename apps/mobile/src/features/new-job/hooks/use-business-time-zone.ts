// The business time zone for the When picker. No route answers it to job.create callers yet, so
// it reads getBoard (only the owner creates jobs in V0, and holds job.view_all). Own key, read
// once: the board's polling is not wanted here. Spec: agent-os/specs/2026-12-14-2355-schedule-time
import { getBoard } from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import { api, valueOrThrow } from "../../auth";

/** A business's zone changes almost never; an hour is plenty. */
const ZONE_STALE_MS = 60 * 60 * 1000;

export function useBusinessTimeZone(businessId: string) {
  return useQuery({
    queryKey: ["newJob", "timeZone", businessId],
    queryFn: async () => valueOrThrow(await api.call(getBoard, { query: { businessId } })).timeZone,
    staleTime: ZONE_STALE_MS,
  });
}
