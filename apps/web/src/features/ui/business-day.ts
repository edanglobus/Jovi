// The business time zone and tech names, from one calendar day (no members route yet, B114).
// Owner pages that show dates wait for it. Only an invite's dates use the browser's zone, and only when
// this read failed (B603). Moved down from jobs (B105).
import { businessClock, getCalendar, valueOrThrow } from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import { getApi } from "../../api";

/** Tech names and the time zone change rarely. */
const BUSINESS_DAY_STALE_MS = 10 * 60_000;

// To pick which calendar day to ask. For dates shown only by an invite whose zone read failed (B603).
export const browserTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

/** The business time zone: pages wait for it. */
export type ZoneState = "known" | "loading" | "failed";

export const readBusinessDay = async (businessId: string, day: string) => {
  const calendar = valueOrThrow(
    await getApi().call(getCalendar, { query: { businessId, from: day, days: 1 } }),
  );
  return { timeZone: calendar.timeZone, techs: calendar.techs };
};

/** The business day query; nothing is asked while `businessId` is null. */
export function useBusinessDay(businessId: string | null) {
  const query = useQuery({
    queryKey: ["businessDay", businessId],
    queryFn: () =>
      readBusinessDay(businessId as string, businessClock(new Date(), browserTimeZone()).day),
    enabled: businessId !== null,
    staleTime: BUSINESS_DAY_STALE_MS,
  });
  const zone: ZoneState = query.data ? "known" : query.isError ? "failed" : "loading";
  return {
    timeZone: query.data?.timeZone ?? null,
    techs: query.data?.techs ?? [],
    zone,
    error: query.error,
    retry: () => {
      void query.refetch();
    },
  };
}
