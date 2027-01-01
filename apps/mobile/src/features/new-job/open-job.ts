// A customer with a job that is not over (B956), said before a second one is made. The web says the same.
import { type ApiClient, addDays, businessClock, searchJobs, valueOrThrow } from "@jovi/shared";
import { t } from "../../i18n";
import { dayAhead, timeText } from "../job-words";

/** Their next one; null: none. Only for a person who sees every job. */
export const openJobOptions = (ask: {
  api: Pick<ApiClient, "call">;
  businessId: string;
  customerId: string | null;
  canList: boolean;
}) => {
  const { api, businessId, customerId, canList } = ask;
  return {
    queryKey: ["jobs", "newJobOpenJob", businessId, customerId] as const,
    enabled: canList && customerId !== null,
    queryFn: async (): Promise<{ start: string } | null> => {
      const { items } = valueOrThrow(
        await api.call(searchJobs, {
          body: {
            businessId,
            customerId: customerId ?? "",
            statuses: ["new", "offered", "accepted", "on_the_way", "arrived"],
            // The latest come first and the soonest is wanted.
            limit: 100,
          },
        }),
      );
      return [...items].sort((a, b) => a.start.localeCompare(b.start))[0] ?? null;
    },
  };
};

/** "Grace already has a job today at 1:45 PM." */
export function openJobText(name: string, start: string, now: Date, timeZone: string): string {
  const { day } = businessClock(new Date(start), timeZone);
  const today = businessClock(now, timeZone).day;
  const isNear = day === today || day === addDays(today, 1);
  const words = day === today ? t("newJob.hasJob.today") : dayAhead(day, today);
  return t("newJob.hasJob", {
    name,
    day: isNear ? words.toLowerCase() : words,
    time: timeText(start, timeZone),
  });
}
