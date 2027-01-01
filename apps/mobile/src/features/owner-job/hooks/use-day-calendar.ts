// The jobs and the days off of one day, to say who is free (design/v4/servlex-look picture 09). No calendar while
// it is read or when it can't be: the hours show without names.
import { getCalendar, valueOrThrow } from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import { api, useSignedIn } from "../../auth";
import { calendarKey } from "../../calendar";
import { timeOffOptions } from "../../time-off";

export function useDayCalendar(businessId: string, day: string) {
  const canRead = useSignedIn()?.businesses[businessId]?.includes("job.view_all") ?? false;
  const { data: calendar } = useQuery({
    queryKey: [...calendarKey(businessId), "hours", day],
    queryFn: async () =>
      valueOrThrow(await api.call(getCalendar, { query: { businessId, from: day, days: 1 } })),
    enabled: canRead,
  });
  const { data } = useQuery(timeOffOptions({ call: api.call, businessId, from: day, canRead }));
  return { calendar, timeOff: Array.isArray(data) ? data : undefined };
}
