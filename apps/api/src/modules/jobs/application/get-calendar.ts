// The owner's calendar for one business (B23). The database decides the days by the business time zone.
import type { Calendar } from "@jovi/shared";
import type { CalendarRepo } from "./ports";

export const getCalendar =
  ({ calendars }: { calendars: CalendarRepo }) =>
  (
    userId: string,
    businessId: string,
    from: string,
    days: number,
    includeCanceled: boolean,
  ): Promise<Calendar> =>
    calendars.read(userId, businessId, from, days, includeCanceled);
