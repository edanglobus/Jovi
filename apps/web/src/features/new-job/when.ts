// When on the New job drawer (B81): a `datetime-local` value is the business's wall time, never
// the browser's, and goes to the API as UTC. Spec: agent-os/specs/2026-12-18-0900-web-new-job-drawer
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
