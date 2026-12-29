// The number on the Jobs tab (B823): how many jobs need you, as the Needs you chip in Jobs says it.
import { isRefused, orRefused, searchJobsTable } from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import { useIsFocused } from "expo-router";
import { api, useSignedIn, valueOrThrow } from "../../auth";
import { jobsBusiness, seesAll } from "../../job-routes";
import { useAppActive } from "../../shell";
import { jobsSearchKey } from "../jobs-read";
import { needsYouAsk } from "../jobs-tab";

// The answer is small, but the API looks at every job of the business for it.
const EVERY = 60_000;

/** 0: no number. Only for someone who sees every job of the business Jobs shows. */
export function useNeedsYouCount(): number {
  const businesses = useSignedIn()?.businesses ?? {};
  const businessId = jobsBusiness(businesses);
  const maySee = businessId !== null && seesAll(businesses[businessId] ?? []);
  const isFocused = useIsFocused();
  const isShown = useAppActive() && isFocused;
  const { data } = useQuery({
    // Under the list's key: what reads the list again after a change reads the number too.
    queryKey: [...jobsSearchKey, "needsYou", businessId],
    queryFn: () =>
      orRefused(async () => {
        const body = needsYouAsk(businessId ?? "");
        return valueOrThrow(await api.call(searchJobsTable, { body })).needsYouJobs;
      }),
    enabled: maySee && isShown,
    refetchInterval: ({ state }) => (isShown && !isRefused(state.data) ? EVERY : false),
    staleTime: 0,
  });
  return !maySee || data === undefined || isRefused(data) ? 0 : data;
}
