// The When row of New job (F1): "Now", or a time picked in the business time zone, never the
// phone's. Spec: agent-os/specs/2026-12-14-2355-schedule-time
import { addDays, businessClock, DEFAULT_LOCALE, formatDate } from "@jovi/shared";
import { pickerDate, type WallTime } from "../job-time";
import type { NewJobDraft } from "./form";

// Moved to job-time (B273, Edit job uses them too); kept here for New job's callers.
export { pickerDate, scheduledAtFromPick, type WallTime } from "../job-time";

/** The picker opens on the next quarter hour. */
const STEP_MINUTES = 15;
const MINUTES_PER_DAY = 24 * 60;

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
  // "12/15/2026, PST". Not formatToParts: on an iPhone it cuts "GMT+2" into "GMT", "+" and "2".
  const zoneName = new Intl.DateTimeFormat(DEFAULT_LOCALE, {
    timeZone: shownZone,
    timeZoneName: "short",
  })
    .format(new Date(scheduledAt))
    .split(", ")
    .at(-1);
  return `${text} ${zoneName}`;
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
