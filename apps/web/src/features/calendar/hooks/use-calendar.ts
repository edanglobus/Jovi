// The asked day (or the week that holds it) of the calendar, asked again every 15 s while the
// page shows and the tab is visible. Leaving the page stops the query.
import { codeOf } from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import { useBusinesses } from "../../auth";
import { useOnline, useVisible, useWasRefused, viewAllBusiness } from "../../ui";
import { readCalendar } from "../api";
import {
  CALENDAR,
  type CalendarPageState,
  type CalendarView,
  calendarRequest,
  calendarState,
  refreshEvery,
} from "../calendar";

export function useCalendar(view: CalendarView, day: string) {
  const businessId = viewAllBusiness(useBusinesses());
  const visible = useVisible();
  const online = useOnline();

  const query = useQuery({
    // Keyed by what is asked, so a day change inside the shown week asks nothing new. Under "jobs":
    // every action on a job reads it again.
    queryKey: ["jobs", CALENDAR, businessId, calendarRequest(view, day)],
    queryFn: () => readCalendar(businessId as string, view, day),
    enabled: businessId !== null,
    refetchInterval: (current) => refreshEvery({ visible, errorCode: codeOf(current.state.error) }),
    staleTime: 0,
    // Customer addresses leave memory once the calendar is off screen.
    gcTime: 0,
  });

  // By business, so Try again or another day after a refusal proves nothing until a good read.
  const wasRefused = useWasRefused(query, businessId);

  const state: CalendarPageState =
    businessId === null
      ? "no_access"
      : calendarState({
          isPending: query.isPending,
          hasData: query.data !== undefined,
          isEmpty: query.data !== undefined && query.data.jobs.length === 0,
          errorCode: query.error ? (codeOf(query.error) ?? "internal") : null,
          online,
        });
  const retry = () => {
    void query.refetch();
  };
  return {
    businessId,
    calendar: query.data,
    state,
    wasRefused,
    retry,
  };
}
