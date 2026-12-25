// When on the New job drawer (B81, B625): a picked day and time is the business's wall time, never the
// browser's, and goes to the API as UTC. Spec: agent-os/specs/2026-12-25-1700-qa-form-fixes
import { businessClock, businessTimeToUtc } from "@jovi/shared";

/** The day and the minute since midnight; one may not be picked yet. */
export interface DayTime {
  day: string;
  minute: number | null;
}

export const noDayTime: DayTime = { day: "", minute: null };

/** A picked UTC time as its day and minute in the business zone. */
export const dayTimeOf = (scheduledAt: string | null, timeZone: string | null): DayTime | null =>
  scheduledAt && timeZone ? businessClock(new Date(scheduledAt), timeZone) : null;

/** Both as UTC; null while one is missing. */
export const scheduledAtOf = ({ day, minute }: DayTime, timeZone: string): string | null =>
  day === "" || minute === null ? null : businessTimeToUtc(day, minute, timeZone).toISOString();
