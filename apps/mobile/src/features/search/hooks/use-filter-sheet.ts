// The filter sheet's data: "Show N jobs" (one row asked, the totals carry the count), the
// owner's tech names from today's calendar, and the caller's saved sets.
import { searchJobs } from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import { api, valueOrThrow } from "../../auth";
import { type SearchContext, type SearchPicks, showCountQuery } from "../search";
import { useSavedSets } from "./use-saved-sets";

export function useFilterSheet(
  ctx: SearchContext | null,
  picks: SearchPicks,
  q: string,
  actions: readonly string[],
  open: boolean,
) {
  const count = useQuery({
    queryKey: ["jobsSearchCount", ctx, picks, q],
    enabled: open && ctx !== null,
    queryFn: async () =>
      valueOrThrow(
        await api.call(searchJobs, { body: showCountQuery(ctx as SearchContext, picks, q) }),
      ),
  });
  return { totals: count.data?.totals ?? null, ...useSavedSets(ctx, actions, open) };
}
