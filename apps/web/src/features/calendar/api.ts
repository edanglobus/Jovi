// The calendar's API call through the web's typed client. A failure throws its error code.
import { getCalendar } from "@jovi/shared";
import { getApi } from "../../api";
import { valueOrThrow } from "../../api-failure";

/** One business day of the calendar (the web shows one day at a time). */
export const readCalendar = async (businessId: string, day: string) =>
  valueOrThrow(await getApi().call(getCalendar, { query: { businessId, from: day, days: 1 } }));
