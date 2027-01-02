// Whether nobody but the signed in person can take a job (B1017): a job is then theirs to take, and there is
// nobody to settle with. The techs are those of today's calendar, as the filter sheet reads them.
import { businessClock, getCalendar, worksAlone } from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import { api, useSignedIn, valueOrThrow } from "../../auth";

/** The techs of the business today. Nothing is asked without the zone; undefined until it is read. */
export function useTechsToday(businessId: string, timeZone: string | undefined) {
  const query = {
    businessId,
    from: businessClock(new Date(), timeZone ?? "UTC").day,
    days: 1,
  };
  return useQuery({
    queryKey: ["calendar", query],
    enabled: timeZone !== undefined,
    queryFn: async () => valueOrThrow(await api.call(getCalendar, { query })),
  }).data?.techs;
}

/** False until it is known: the page is then as for a team. */
export function useWorksAlone(businessId: string, timeZone: string | undefined): boolean {
  const me = useSignedIn()?.userId ?? null;
  return worksAlone(useTechsToday(businessId, timeZone) ?? [], me);
}
