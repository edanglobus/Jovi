// One business's calendar for a day or a week, asked again every 15 s while it shows and the app
// is in front.
import { getCalendar } from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import { useIsFocused } from "expo-router";
import { ApiFailure, api, valueOrThrow } from "../../auth";
import { useAppActive } from "../../shell";
import {
  type CalendarView,
  calendarQueryKey,
  calendarRequest,
  calendarState,
  refreshEvery,
} from "../calendar";

const codeOf = (error: unknown) => (error instanceof ApiFailure ? error.code : null);

export function useCalendar(businessId: string, view: CalendarView, day: string) {
  const focused = useIsFocused();
  const appActive = useAppActive();
  const { from, days } = calendarRequest(view, day);
  const calendar = useQuery({
    queryKey: calendarQueryKey(businessId, from, days),
    queryFn: async () =>
      valueOrThrow(await api.call(getCalendar, { query: { businessId, from, days } })),
    refetchInterval: (query) =>
      refreshEvery({ appActive, focused, errorCode: codeOf(query.state.error) }),
    // Back in front or back on Today: read at once, don't wait for the next tick.
    staleTime: 0,
    // Addresses and tech names leave memory once the calendar is off screen.
    gcTime: 0,
  });
  const state = calendarState({
    isPending: calendar.isPending,
    hasData: calendar.data !== undefined,
    errorCode: codeOf(calendar.error),
  });
  return { calendar, state };
}
