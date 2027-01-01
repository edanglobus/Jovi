// The caller's saved sets of the shown business (B153), the owner's tech names from today's
// calendar, and a save that refreshes the list. Shared by the filter sheet and Saved sets (B199).
import { getCalendar, listSavedFilters, saveFilters } from "@jovi/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, useSignedIn, valueOrThrow } from "../../auth";
import {
  type SaveSet,
  type SearchContext,
  savedSetsQuery,
  techCalendarQuery,
  techChoices,
} from "../search";

export function useSavedSets(ctx: SearchContext | null, actions: readonly string[], open: boolean) {
  const me = useSignedIn()?.userId ?? null;
  const queryClient = useQueryClient();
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
  const savedKey = ["savedFilters", ctx?.businessId ?? null];
  const saved = useQuery({
    queryKey: savedKey,
    enabled: open && ctx !== null,
    queryFn: async () =>
      valueOrThrow(
        await api.call(listSavedFilters, { query: savedSetsQuery(ctx as SearchContext) }),
      ),
  });
  const save: SaveSet = async (body) => {
    const answer = await api.call(saveFilters, { body });
    if (answer.ok) await queryClient.invalidateQueries({ queryKey: savedKey });
    return answer;
  };
  return {
    techs: techChoices(actions, calendar.data, me),
    savedSets: saved.data?.savedFilters ?? [],
    /** null: not read yet, or the read failed. */
    readSets: saved.data?.savedFilters ?? null,
    save,
  };
}
