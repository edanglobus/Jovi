// "Show N jobs" in the filter sheet: one row asked, the totals carry the count.
import { searchJobs } from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import { api, valueOrThrow } from "../../auth";
import { filterCountQuery, type HistoryContext, type HistoryFilters, totalJobs } from "../history";

export function useFilterCount(ctx: HistoryContext | null, filters: HistoryFilters, open: boolean) {
  const query = useQuery({
    queryKey: ["historyCount", ctx, filters],
    enabled: open && ctx !== null,
    queryFn: async () =>
      valueOrThrow(
        await api.call(searchJobs, { body: filterCountQuery(ctx as HistoryContext, filters) }),
      ),
  });
  return query.data ? totalJobs(query.data.totals) : null;
}
