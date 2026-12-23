// The tech's schedule for this week, asked again every 15 s while it shows and the app is in
// front, plus each business's notification switches for the reminder line, and my still-open
// jobs from before today (B88), read with it from the job search. With no network the saved
// copy shows under the offline card (B94).
import { listNotificationSettings, type NotificationSetting, searchJobs } from "@jovi/shared";
import { skipToken, useQueries, useQuery } from "@tanstack/react-query";
import { useIsFocused } from "expo-router";
import { api, isOffline, useSignedIn, valueOrThrow } from "../../auth";
import { useAppActive } from "../../shell";
import { earlierRowsKey } from "../earlier-rows";
import {
  earlierJobs,
  earlierJobsSearch,
  earlierQueryTiming,
  refreshEvery,
  scheduleState,
} from "../schedule";
import { readMySchedule } from "./phone-reads";

export function useMySchedule() {
  const focused = useIsFocused();
  const appActive = useAppActive();
  const userId = useSignedIn()?.userId;
  const read = useQuery({
    queryKey: ["mySchedule", userId],
    // No `from`: the API starts at each business's today; days default to 7.
    queryFn: userId ? () => readMySchedule(userId) : skipToken,
    refetchInterval: () => refreshEvery({ appActive, focused }),
    // Back in front or back on screen: read at once, don't wait for the next tick.
    staleTime: 0,
    // Addresses leave memory once the screen is gone.
    gcTime: 0,
  });
  const schedule = { data: read.data?.value, refetch: read.refetch };
  const businessIds = schedule.data?.businesses.map((business) => business.id) ?? [];
  // Same key as the notification settings screen, so a switch changed there shows here.
  const settings = useQueries({
    queries: businessIds.map((businessId) => ({
      queryKey: ["notificationSettings", businessId],
      queryFn: async () =>
        valueOrThrow(await api.call(listNotificationSettings, { query: { businessId } })).settings,
    })),
    combine: (results) =>
      new Map<string, NotificationSetting[]>(
        results.flatMap((result, i) => {
          const id = businessIds[i];
          return result.data && id ? [[id, result.data] as const] : [];
        }),
      ),
  });
  // Its failure or offline never replaces the agenda states: the agenda shows without it.
  // Needs the schedule's businesses for "before today"; `to` in the key moves it at midnight.
  const search =
    schedule.data && userId ? earlierJobsSearch(userId, schedule.data.businesses) : null;
  const earlierRows = useQuery({
    queryKey: earlierRowsKey(userId, search?.to),
    // skipToken: no search (no user or schedule yet) means no read, so no stand-in body.
    queryFn: search
      ? async () => valueOrThrow(await api.call(searchJobs, { body: search })).items
      : skipToken,
    ...earlierQueryTiming({ appActive, focused }),
  });
  const earlier =
    schedule.data && earlierRows.data && userId
      ? earlierJobs(schedule.data, earlierRows.data, userId)
      : undefined;
  const state = scheduleState({
    isPending: read.isPending,
    hasData: schedule.data !== undefined,
    offline: read.data?.saved === true || isOffline(read.error),
  });
  return { schedule, earlier, settings, state };
}
