// The phone's date and time picker in the business time zone, never the phone's.
// Spec: agent-os/specs/2026-12-14-2355-schedule-time
import { businessTimeToUtc } from "@jovi/shared";

const pad = (value: number) => String(value).padStart(2, "0");

/** A business wall time: its day (`yyyy-mm-dd`) and minutes since its midnight. */
export interface WallTime {
  day: string;
  minute: number;
}

/** A wall time as the picker's Date (local fields hold the business's wall time; see scheduledAtFromPick). */
export function pickerDate({ day, minute }: WallTime): Date {
  const [year, month, date] = day.split("-").map(Number) as [number, number, number];
  return new Date(year, month - 1, date, Math.floor(minute / 60), minute % 60);
}

/**
 * The picker's Date only carries wall-clock fields: its local day and time are read as the
 * business's wall time, so the phone's own zone never moves the pick. A wall time in the phone's
 * spring-forward gap may shift an hour in `new Date`; business zones are US, like most phones.
 */
export function scheduledAtFromPick(picked: Date, businessTimeZone: string): string {
  const day = `${picked.getFullYear()}-${pad(picked.getMonth() + 1)}-${pad(picked.getDate())}`;
  const minute = picked.getHours() * 60 + picked.getMinutes();
  return businessTimeToUtc(day, minute, businessTimeZone).toISOString();
}

/** "yyyy-mm-dd" of a picked Date, which carries the day in the phone's own zone. */
export const dayOfPick = (picked: Date): string =>
  [picked.getFullYear(), picked.getMonth() + 1, picked.getDate()]
    .map((part) => String(part).padStart(2, "0"))
    .join("-");
