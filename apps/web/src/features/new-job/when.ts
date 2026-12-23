// When on the New job drawer (B81, B380): a typed day and time is the business's wall time, never the
// browser's, and goes to the API as UTC. Spec: agent-os/specs/2026-12-23-0017-web-new-job-short
import { businessClock, businessTimeToUtc } from "@jovi/shared";

const pad = (value: number) => String(value).padStart(2, "0");
const INPUT = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})$/;

const asInput = ({ day, minute }: { day: string; minute: number }) =>
  `${day}T${pad(Math.floor(minute / 60))}:${pad(minute % 60)}`;

/** "2026-12-19T14:00" in the business zone, as UTC; null when nothing (or nothing valid) is picked. */
export function scheduledAtFromInput(value: string, timeZone: string): string | null {
  const match = INPUT.exec(value);
  if (!match) return null;
  const [, day, hours, minutes] = match as unknown as [string, string, string, string];
  return businessTimeToUtc(day, Number(hours) * 60 + Number(minutes), timeZone).toISOString();
}

/** A picked UTC time as the input shows it, in the business zone. */
export const inputValue = (scheduledAt: string, timeZone: string): string =>
  asInput(businessClock(new Date(scheduledAt), timeZone));

/** The earliest the input offers: the business's now. */
export const inputMinimum = (now: Date, timeZone: string): string =>
  asInput(businessClock(now, timeZone));

/** The day and time boxes, as typed; one may be empty. */
export interface DayTime {
  day: string;
  time: string;
}

export const noDayTime: DayTime = { day: "", time: "" };

/** A picked UTC time in the two boxes. */
export function dayTimeOf(scheduledAt: string | null, timeZone: string | null): DayTime | null {
  if (!scheduledAt || !timeZone) return null;
  const [day = "", time = ""] = inputValue(scheduledAt, timeZone).split("T");
  return { day, time };
}

/** Both boxes as UTC; null while one is empty. */
export const scheduledAtOf = ({ day, time }: DayTime, timeZone: string): string | null =>
  scheduledAtFromInput(`${day}T${time}`, timeZone);

/** The business's today. */
export const todayIn = (now: Date, timeZone: string): string => businessClock(now, timeZone).day;
