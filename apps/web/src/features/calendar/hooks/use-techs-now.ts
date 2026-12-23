// Who is free now, for the heads of today's Day: Today's board, asked as often as the calendar.
import { codeOf, type TodayTech } from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import { useVisible } from "../../ui";
import { readTechsNow } from "../api";
import { CALENDAR, refreshEvery } from "../calendar";

/** Undefined while it is not asked, loads or fails: then the heads say only the number of jobs. */
export function useTechsNow(businessId: string | null, isToday: boolean): TodayTech[] | undefined {
  const visible = useVisible();
  const query = useQuery({
    queryKey: ["jobs", CALENDAR, businessId, "techs-now"],
    queryFn: () => readTechsNow(businessId as string),
    enabled: businessId !== null && isToday,
    refetchInterval: ({ state }) => refreshEvery({ visible, errorCode: codeOf(state.error) }),
    staleTime: 0,
    // Tech names and phones leave memory once the day is off screen.
    gcTime: 0,
  });
  return isToday && query.isSuccess ? query.data : undefined;
}
