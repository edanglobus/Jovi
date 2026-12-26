// The When row of New job (F1, B379): Now, Later today or Pick a day, in the business time zone, never
// the phone's. Specs: agent-os/specs/2026-12-14-2355-schedule-time, 2026-12-23-1435-phone-new-job-short
import {
  addDays,
  businessClock,
  businessTimeToUtc,
  DEFAULT_LOCALE,
  dateTimeFormat,
  formatDate,
  todayIn,
  type When,
} from "@jovi/shared";
import { t } from "../../i18n";
import { pickerDate, scheduledAtFromPick, type WallTime } from "../job-time";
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

/** Where Later today's time picker opens: the next quarter hour, never tomorrow. */
export function laterTodayStart(now: Date, businessTimeZone: string): WallTime {
  const { day, minute } = businessClock(now, businessTimeZone);
  const next = Math.ceil(minute / STEP_MINUTES) * STEP_MINUTES;
  return { day, minute: Math.min(next, MINUTES_PER_DAY - STEP_MINUTES) };
}

/** The choices that open the phone's picker. */
export type LaterWhen = Exclude<When, "now">;

/** Where the picker of a choice opens: the time it already has, else the start of that choice. */
export function pickerOpensAt(
  draft: Pick<NewJobDraft, "when" | "scheduledAt">,
  open: { when: LaterWhen; timeZone: string; now: Date },
): WallTime {
  const { when, timeZone, now } = open;
  if (when === "scheduled") return pickerStart(now, timeZone, draft.scheduledAt);
  const picked =
    draft.when === "today" && draft.scheduledAt !== null
      ? businessClock(new Date(draft.scheduledAt), timeZone)
      : null;
  return picked?.day === todayIn(now, timeZone) ? picked : laterTodayStart(now, timeZone);
}

/** The draft with a picked time; as it was when the picker was closed. */
export function withPick(
  draft: NewJobDraft,
  pick: { when: LaterWhen; picked: Date | null; timeZone: string; now: Date },
): NewJobDraft {
  const { when, picked, timeZone, now } = pick;
  if (picked === null) return draft;
  // The time picker's Date may carry any day: Later today is always the business's today.
  const scheduledAt =
    when === "today"
      ? businessTimeToUtc(
          todayIn(now, timeZone),
          picked.getHours() * 60 + picked.getMinutes(),
          timeZone,
        ).toISOString()
      : scheduledAtFromPick(picked, timeZone);
  return { ...draft, when, scheduledAt };
}

/** The line under When while there is no zone to pick a time in; Now still works. */
export function whenNote(zone: {
  timeZone: string | undefined;
  failed: boolean;
  /** No business is picked yet (Add a job). */
  needsBusiness?: boolean;
}): string | null {
  if (zone.timeZone !== undefined) return null;
  if (zone.needsBusiness) return t("addJob.zoneNeedsBusiness");
  return t(zone.failed ? "newJob.zoneFailed" : "newJob.zoneLoading");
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
  const zoneName = dateTimeFormat(DEFAULT_LOCALE, {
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
