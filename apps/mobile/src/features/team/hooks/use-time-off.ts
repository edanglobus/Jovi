// The days off of one business from a day on (B624), for who sees every job. The read is in features/time-off.
import type { TimeOff } from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import { api, useSignedIn } from "../../auth";
import { timeOffOptions } from "../../time-off";

export interface TimeOffRead {
  /** Undefined while they load, after a failure and without the access: no day off shows. */
  timeOff: TimeOff[] | undefined;
  /** False: they don't see every job, so not who is off either. */
  canRead: boolean;
  isFailed: boolean;
  readAgain: () => void;
}

export function useTimeOff(businessId: string, from: string | null): TimeOffRead {
  const canRead = useSignedIn()?.businesses[businessId]?.includes("job.view_all") ?? false;
  const query = useQuery(timeOffOptions({ call: api.call, businessId, from, canRead }));
  const { data, refetch } = query;
  return {
    timeOff: Array.isArray(data) ? data : undefined,
    canRead,
    isFailed: canRead && !Array.isArray(data) && !query.isPending,
    readAgain: () => void refetch(),
  };
}
