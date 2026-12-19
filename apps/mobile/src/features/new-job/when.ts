// The When row of New job (F1): "Now", or a time picked in the business time zone, never the
// phone's. Spec: agent-os/specs/2026-12-14-2355-schedule-time
import {
  addDays,
  businessClock,
  businessTimeToUtc,
  DEFAULT_LOCALE,
  formatDate,
} from "@jovi/shared";
import type { NewJobDraft } from "./form";

/** A business wall time: its day (`yyyy-mm-dd`) and minutes since its midnight. */
export interface WallTime {
  day: string;
  minute: number;
}

/** The picker opens on the next quarter hour. */
const STEP_MINUTES = 15;
const MINUTES_PER_DAY = 24 * 60;

const pad = (value: number) => String(value).padStart(2, "0");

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

/** A wall time as the picker's Date (local fields hold the business's wall time; see the gap note above). */
export function pickerDate({ day, minute }: WallTime): Date {
  const [year, month, date] = day.split("-").map(Number) as [number, number, number];
  return new Date(year, month - 1, date, Math.floor(minute / 60), minute % 60);
}

/** Where the picker opens: the picked time, or the business's now rounded up to a quarter hour. */
export function pickerStart(
  now: Date,
  businessTimeZone: string,
  scheduledAt: string | null,
): WallTime {
  if (scheduledAt !== null) return businessClock(new Date(scheduledAt), businessTimeZone);
  const clock = businessClock(now, businessTimeZone);
  const minute = Math.ceil(clock.minute / STEP_MINUTES) * STEP_MINUTES;
  return minute >= MINUTES_PER_DAY
    ? { day: addDays(clock.day, 1), minute: minute - MINUTES_PER_DAY }
    : { day: clock.day, minute };
}

/** The earliest time the picker allows: the business's now, as a picker Date. */
export const pickerMinimum = (now: Date, businessTimeZone: string): Date =>
  pickerDate(businessClock(now, businessTimeZone));

/**
 * The picked time as the business sees it; the zone's short name when the phone is elsewhere.
 * With no business zone (failed), the phone's time and zone name, so what goes out is never hidden.
 */
export function whenRowText(
  scheduledAt: string,
  zones: { businessTimeZone: string | undefined; deviceTimeZone: string },
): string {
  const { businessTimeZone, deviceTimeZone } = zones;
  const shownZone = businessTimeZone ?? deviceTimeZone;
  const text = formatDate(scheduledAt, { locale: DEFAULT_LOCALE, timeZone: shownZone });
  if (businessTimeZone === deviceTimeZone) return text;
  const zoneName = new Intl.DateTimeFormat(DEFAULT_LOCALE, {
    timeZone: shownZone,
    timeZoneName: "short",
  })
    .formatToParts(new Date(scheduledAt))
    .find((part) => part.type === "timeZoneName")?.value;
  return zoneName ? `${text} ${zoneName}` : text;
}

/** Back to "Now": the picked time is dropped, so it is never sent. */
export const chooseNow = (draft: NewJobDraft): NewJobDraft => ({
  ...draft,
  when: "now",
  scheduledAt: null,
});

/** The picker needs the business time zone; while it loads or failed, it does not open. */
export const canOpenPicker = (businessTimeZone: string | undefined): businessTimeZone is string =>
  businessTimeZone !== undefined;

/** The phone's own zone, only to decide if the business zone's name is shown. */
export const deviceTimeZone = (): string => Intl.DateTimeFormat().resolvedOptions().timeZone;
