// When in the new look (B907): the times an owner says most, each one press, and any other. Rules: shared's
// new-job-when.ts, the web's are the same.
import { businessClock, type WhenPart, type WhenTime, whenTimes } from "@jovi/shared";
import { t } from "../../i18n";
import { dayAhead, timeText } from "../job-words";

export type WhenPick = "now" | WhenTime["value"] | "other";

/** "Today, 4:00 PM", "Tomorrow, 8:00 AM", "Tue, Dec 29, 9:15 AM" */
function timeWords(at: string, now: Date, timeZone: string): string {
  const { day } = businessClock(new Date(at), timeZone);
  const today = businessClock(now, timeZone).day;
  return t("newJob.when.at", {
    day: day === today ? t("newJob.when.todayWord") : dayAhead(day, today),
    time: timeText(at, timeZone),
  });
}

/** `at`: none for Now, and for Other time, which asks for one. With no time zone yet only those two. */
export function whenChoices(
  part: WhenPart,
  now: Date,
  timeZone: string | undefined,
): { value: WhenPick; label: string; at: string | null }[] {
  const times =
    timeZone === undefined
      ? []
      : whenTimes(part, now, timeZone).map(({ value, scheduledAt }) => ({
          value,
          label: timeWords(scheduledAt, now, timeZone),
          at: scheduledAt,
        }));
  return [
    { value: "now", label: t("newJob.when.now"), at: null },
    ...times,
    { value: "other", label: t("newJob.when.other"), at: null },
  ];
}
