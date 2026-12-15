// The calendar's API call through the web's typed client. A failure throws its error code.
import { type CalendarView, calendarRequest, getCalendar } from "@jovi/shared";
import { getApi } from "../../api";
import { valueOrThrow } from "../../api-failure";

/** The day (`days` 1) or the Monday-to-Sunday week that holds `day` (`days` 7). */
export const readCalendar = async (businessId: string, view: CalendarView, day: string) =>
  valueOrThrow(
    await getApi().call(getCalendar, { query: { businessId, ...calendarRequest(view, day) } }),
  );
