// When in the new look (B908): the times an owner says most, each one press, and any other.
// Spec: agent-os/specs/2026-12-28-1400-servlex-look
import { addDays, businessClock, pickedWhen, type WhenPart, whenTimes } from "@jovi/shared";
import { t } from "../../i18n";
import { dayName, timeText } from "../ui";

/** `picked` is a time none of the others says, as one from a free spot. */
export type WhenPick = "now" | "today" | "tomorrow" | "picked" | "other";

export const NOW_PART: WhenPart = { when: "now", scheduledAt: null };
export const atTime = (scheduledAt: string): WhenPart => ({ when: "scheduled", scheduledAt });

export interface WhenChoice {
  value: WhenPick;
  label: string;
  /** null: Other time asks for one. */
  part: WhenPart | null;
}

/** "Today, 4:00 PM" */
const timeWords = (at: string, now: Date, timeZone: string) =>
  t("newJob.when.at", {
    day: dayName(businessClock(new Date(at), timeZone).day, now, timeZone),
    time: timeText(new Date(at), timeZone),
  });

/** The same inside a sentence: "now", "tomorrow, 8:00 AM", "Tue, Dec 29, 9:15 AM". Null: no time yet. */
export function whenInLine(
  { when, scheduledAt }: WhenPart,
  now: Date,
  timeZone: string | null,
): string | null {
  if (when === "now") return t("newJob.line.now");
  if (!scheduledAt || !timeZone) return null;
  const words = timeWords(scheduledAt, now, timeZone);
  const today = businessClock(now, timeZone).day;
  const isNear = businessClock(new Date(scheduledAt), timeZone).day <= addDays(today, 1);
  return isNear ? `${words.charAt(0).toLowerCase()}${words.slice(1)}` : words;
}

export function whenChoicesOf(
  part: WhenPart,
  now: Date,
  /** null: not known, so only Now can be picked. */
  timeZone: string | null,
): WhenChoice[] {
  const first: WhenChoice = { value: "now", label: t("newJob.when.now"), part: NOW_PART };
  const other: WhenChoice = { value: "other", label: t("newJob.when.other"), part: null };
  if (timeZone === null) return [first, other];
  const later = whenTimes(part, now, timeZone).map(
    ({ value, scheduledAt }): WhenChoice => ({
      value,
      label: timeWords(scheduledAt, now, timeZone),
      part: value === "picked" ? { when: part.when, scheduledAt } : atTime(scheduledAt),
    }),
  );
  return [first, ...later, other];
}

/** The choice the draft is on; null: a time was asked for and none is picked yet. */
export const whenPicked = (
  part: WhenPart,
  now: Date,
  timeZone: string | null,
): Exclude<WhenPick, "other"> | null =>
  pickedWhen(timeZone === null ? [] : whenTimes(part, now, timeZone), part);
