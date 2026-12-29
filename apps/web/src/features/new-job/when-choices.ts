// When in the new look (B908): the times an owner says most, each one press, and any other.
// Spec: agent-os/specs/2026-12-28-1400-servlex-look
import { addDays, businessClock, businessTimeToUtc, DEFAULT_LOCALE, formatDay } from "@jovi/shared";
import { t } from "../../i18n";
import { timeText } from "../ui";
import type { NewJobDraft } from "./form";

/** 4:00 PM today, 8:00 AM tomorrow. */
const LATER_TODAY = 16 * 60;
const TOMORROW = 8 * 60;

/** `picked` is a time none of the others says, as one from a free spot. */
export type WhenPick = "now" | "today" | "tomorrow" | "picked" | "other";

/** What the draft says of When. */
export type WhenPart = Pick<NewJobDraft, "when" | "scheduledAt">;
export const NOW_PART: WhenPart = { when: "now", scheduledAt: null };
export const atTime = (scheduledAt: string): WhenPart => ({ when: "scheduled", scheduledAt });

export interface WhenChoice {
  value: WhenPick;
  label: string;
  /** null: Other time asks for one. */
  part: WhenPart | null;
}

/** "Today", "Tomorrow", "Fri, Jan 1". */
export function dayName(day: string, now: Date, timeZone: string): string {
  const today = businessClock(now, timeZone).day;
  if (day === today) return t("jobs.band.today");
  if (day === addDays(today, 1)) return t("jobs.band.tomorrow");
  return formatDay(day, DEFAULT_LOCALE);
}

/** "Today, 4:00 PM" */
const timeWords = (at: string, now: Date, timeZone: string) =>
  t("newJob.when.at", {
    day: dayName(businessClock(new Date(at), timeZone).day, now, timeZone),
    time: timeText(new Date(at), timeZone),
  });

export function whenChoicesOf(
  { when, scheduledAt }: WhenPart,
  now: Date,
  /** null: not known, so only Now can be picked. */
  timeZone: string | null,
): WhenChoice[] {
  const first: WhenChoice = { value: "now", label: t("newJob.when.now"), part: NOW_PART };
  const other: WhenChoice = { value: "other", label: t("newJob.when.other"), part: null };
  if (timeZone === null) return [first, other];
  const { day } = businessClock(now, timeZone);
  const at = (value: WhenPick, on: string, minute: number): WhenChoice => {
    const time = businessTimeToUtc(on, minute, timeZone).toISOString();
    return { value, label: timeWords(time, now, timeZone), part: atTime(time) };
  };
  const all = [at("today", day, LATER_TODAY), at("tomorrow", addDays(day, 1), TOMORROW)].filter(
    ({ part }) => Date.parse(part?.scheduledAt ?? "") > now.getTime(),
  );
  const isShown = all.some(({ part }) => part?.scheduledAt === scheduledAt);
  const own: WhenChoice[] =
    when === "now" || scheduledAt === null || isShown
      ? []
      : [
          {
            value: "picked",
            label: timeWords(scheduledAt, now, timeZone),
            part: { when, scheduledAt },
          },
        ];
  const later = [...own, ...all].sort((a, b) =>
    (a.part?.scheduledAt ?? "").localeCompare(b.part?.scheduledAt ?? ""),
  );
  return [first, ...later, other];
}

/** The choice the draft is on; null: a time was asked for and none is picked yet. */
export const whenPicked = (
  choices: readonly WhenChoice[],
  { when, scheduledAt }: WhenPart,
): WhenPick | null =>
  when === "now"
    ? "now"
    : (choices.find(({ part }) => part !== null && part.scheduledAt === scheduledAt)?.value ??
      null);
