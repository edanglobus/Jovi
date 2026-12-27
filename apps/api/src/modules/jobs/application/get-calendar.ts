// The owner's calendar for one business (B23). The database decides the days by the business time zone.
import type { Calendar } from "@jovi/shared";
import { phoneToCall } from "./own-phone";
import type { CalendarRepo } from "./ports";

export const getCalendar =
  ({ calendars }: { calendars: CalendarRepo }) =>
  async (
    userId: string,
    businessId: string,
    from: string,
    days: number,
    includeCanceled: boolean,
  ): Promise<Calendar> => {
    const calendar = await calendars.read(userId, businessId, from, days, includeCanceled);
    return {
      ...calendar,
      jobs: calendar.jobs.map((job) => ({
        ...job,
        techPhone: phoneToCall(userId, job.techId, job.techPhone),
      })),
    };
  };
