// The tech's schedule for this week, asked again every 15 s while it shows and the app is in
// front, and my still-open jobs from before today (B88), read with it from the job search. With no
// network the saved copy shows (B94). Read by My schedule and by Today (B352).
import {
  isRefused,
  listNotificationSettings,
  type NotificationSetting,
  orRefused,
  searchJobs,
} from "@jovi/shared";
import { skipToken, useQueries, useQuery } from "@tanstack/react-query";
import { useIsFocused } from "expo-router";
import { api, isOffline, useOffline, useSignedIn, valueOrThrow } from "../../auth";
import { useAppActive } from "../../shell";
import { earlierRowsKey } from "../earlier-rows";
import { earlierJobs, earlierJobsSearch, earlierQueryTiming, scheduleState } from "../schedule";
import { scheduleOptions } from "../schedule-read";
import { readMySchedule } from "./phone-reads";

/** `works` false: the person works no jobs, so nothing is asked. */
export function useMySchedule(works = true) {
  const view = { focused: useIsFocused(), appActive: useAppActive() };
  const signedIn = useSignedIn();
  const userId = works ? signedIn?.userId : undefined;
  const read = useQuery(scheduleOptions(readMySchedule, userId, view));
  const answer = isRefused(read.data) ? undefined : read.data;
  const schedule = {
    data: answer?.value,
    /** Minutes count from the last read. */
    readAt: new Date(read.dataUpdatedAt),
    refetch: read.refetch,
  };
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
    enabled: search !== null && view.focused && view.appActive,
    ...earlierQueryTiming(view),
  });
  const earlier =
    schedule.data && earlierRows.data && userId
      ? earlierJobs(schedule.data, earlierRows.data, userId)
      : undefined;
  // Asked again after it failed: the words stay, or they and the gray rows would take turns.
  const isAskedAgain = read.isPending && read.errorUpdateCount > 0;
  const isStillOffline = useOffline() && isAskedAgain;
  const state = scheduleState({
    isPending: read.isPending && !isAskedAgain,
    hasData: schedule.data !== undefined,
    offline: answer?.saved === true || isOffline(read.error) || isStillOffline,
  });
  return { schedule, earlier, state };
}

/** Each business's notification switches, for the reminder line; null: refused. */
export function useReminderSettings(businessIds: readonly string[]) {
  // Same key as the notification settings screen, so a switch changed there shows here.
  return useQueries({
    queries: businessIds.map((businessId) => ({
      queryKey: ["notificationSettings", businessId],
      queryFn: () =>
        orRefused(
          async () =>
            valueOrThrow(await api.call(listNotificationSettings, { query: { businessId } }))
              .settings,
        ),
    })),
    combine: (results) =>
      new Map<string, NotificationSetting[] | null>(
        results.flatMap((result, i) => {
          const id = businessIds[i];
          return result.data && id
            ? [[id, isRefused(result.data) ? null : result.data] as const]
            : [];
        }),
      ),
  });
}
