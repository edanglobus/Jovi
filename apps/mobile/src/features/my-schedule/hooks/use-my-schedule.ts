// The tech's schedule for this week, asked again every 15 s while it shows and the app is in
// front, plus each business's notification switches for the reminder line.
import { getMySchedule, listNotificationSettings, type NotificationSetting } from "@jovi/shared";
import { useQueries, useQuery } from "@tanstack/react-query";
import { useIsFocused } from "expo-router";
import { ApiFailure, api, valueOrThrow } from "../../auth";
import { useAppActive } from "../../shell";
import { refreshEvery, scheduleState } from "../schedule";

const codeOf = (error: unknown) => (error instanceof ApiFailure ? error.code : null);

export function useMySchedule() {
  const focused = useIsFocused();
  const appActive = useAppActive();
  const schedule = useQuery({
    queryKey: ["mySchedule"],
    // No `from`: the API starts at each business's today; days default to 7.
    queryFn: async () => valueOrThrow(await api.call(getMySchedule, { query: {} })),
    refetchInterval: () => refreshEvery({ appActive, focused }),
    // Back in front or back on screen: read at once, don't wait for the next tick.
    staleTime: 0,
    // Addresses leave memory once the screen is gone.
    gcTime: 0,
  });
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
  const state = scheduleState({
    isPending: schedule.isPending,
    hasData: schedule.data !== undefined,
    errorCode: codeOf(schedule.error),
  });
  return { schedule, settings, state };
}
