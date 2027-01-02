// The chosen time in words, on its pill (B1034).
import { businessClock, type WhenPart } from "@jovi/shared";
import { t } from "../../i18n";
import { dayName, timeText } from "../ui";

export const NOW_PART: WhenPart = { when: "now", scheduledAt: null };
export const atTime = (scheduledAt: string): WhenPart => ({ when: "scheduled", scheduledAt });

/** "Today, 4:00 PM", "Tue, Jan 5, 9:45 AM" */
export const startWords = (at: string, now: Date, timeZone: string): string =>
  t("newJob.when.at", {
    day: dayName(businessClock(new Date(at), timeZone).day, now, timeZone),
    time: timeText(new Date(at), timeZone),
  });
