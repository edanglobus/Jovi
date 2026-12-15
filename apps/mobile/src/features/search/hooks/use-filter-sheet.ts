// The filter sheet's data: "Show N jobs" (one row asked, the totals carry the count), the
// owner's tech names from today's calendar, and the caller's saved sets.
import { getCalendar, listSavedFilters, saveFilters, searchJobs } from "@jovi/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, valueOrThrow } from "../../auth";
import {
  type PressShowInput,
  type SearchContext,
  type SearchPicks,
  showCountQuery,
  techCalendarQuery,
  techChoices,
} from "../search";

export function useFilterSheet(
  ctx: SearchContext | null,
  picks: SearchPicks,
  q: string,
  actions: readonly string[],
  open: boolean,
) {
  const queryClient = useQueryClient();
  const count = useQuery({
    queryKey: ["jobsSearchCount", ctx, picks, q],
    enabled: open && ctx !== null,
    queryFn: async () =>
      valueOrThrow(
        await api.call(searchJobs, { body: showCountQuery(ctx as SearchContext, picks, q) }),
      ),
  });
  const calendarAsk = ctx ? techCalendarQuery(ctx, actions) : null;
  const calendar = useQuery({
    queryKey: ["calendar", calendarAsk],
    enabled: open && calendarAsk !== null,
    queryFn: async () =>
      valueOrThrow(
        await api.call(getCalendar, {
          query: calendarAsk as NonNullable<typeof calendarAsk>,
        }),
      ),
  });
  const businessId = ctx?.businessId ?? null;
  const savedKey = ["savedFilters", businessId];
  const saved = useQuery({
    queryKey: savedKey,
    enabled: open && businessId !== null,
    queryFn: async () =>
      valueOrThrow(
        await api.call(listSavedFilters, { query: { businessId: businessId as string } }),
      ),
  });
  return {
    totals: count.data?.totals ?? null,
    techs: techChoices(actions, calendar.data),
    savedSets: saved.data?.savedFilters ?? [],
    save: async (body: Parameters<PressShowInput["save"]>[0]) => {
      const answer = await api.call(saveFilters, { body });
      if (answer.ok) await queryClient.invalidateQueries({ queryKey: savedKey });
      return answer;
    },
  };
}
