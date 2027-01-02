// The team's day on Who goes (B1035): what each one has on the job's day, read again every minute.
import { businessClock, type Calendar, getCalendar } from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import { api, valueOrThrow } from "../../auth";
import { useAppActive } from "../../shell";

const MINUTE = 60_000;

/** null: not read yet, or it could not be; then the page says who is free with no line. */
export function useTeamDay(input: {
  businessId: string;
  /** When the job starts, in UTC. */
  start: string;
  timeZone: string | undefined;
  canList: boolean;
}): Calendar | null {
  const { businessId, start, timeZone, canList } = input;
  const isActive = useAppActive();
  const from = timeZone ? businessClock(new Date(start), timeZone).day : "";
  const { data } = useQuery({
    queryKey: ["newJob", "teamDay", businessId, from],
    enabled: canList && from !== "",
    staleTime: 0,
    gcTime: 0,
    refetchInterval: isActive ? MINUTE : false,
    queryFn: async () =>
      valueOrThrow(await api.call(getCalendar, { query: { businessId, from, days: 1 } })),
  });
  return data ?? null;
}
