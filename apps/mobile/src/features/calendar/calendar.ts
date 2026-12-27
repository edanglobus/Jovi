// The calendar page (B506): the business and what is picked, the query's key and how often it is read. The API
// picks the jobs by the business days; days here follow the business time zone, never the phone's.
// Specs: agent-os/specs/2026-12-14-2030-calendar and 2026-12-24-0040-phone-calendar-v4
import { type BusinessActions, businessClock, isGoneCode, shiftDay } from "@jovi/shared";
import type { FilterChip } from "@jovi/ui";
import { t } from "../../i18n";

// The pure calendar time code lives in @jovi/shared (B104, shared with the owner web).
export { calendarRequest, nowLine, shiftDay, weekDays } from "@jovi/shared";

export const calendarRoute = "/calendar";

/** Every week of one business's calendar; a feature that changes a job reads it again (B250). */
export const calendarKey = (businessId: string) => ["calendar", businessId];
export const calendarQueryKey = (businessId: string, from: string, days: number) => [
  ...calendarKey(businessId),
  from,
  days,
];

/** What the person picked; null: the first business, its today, everyone. */
export interface CalendarPicks {
  businessId: string | null;
  day: string | null;
  /** The first of the seven days shown; null: today, so what is ahead shows. */
  from: string | null;
  techId: string | null;
}

/** The chip that is no tech. */
export const EVERYONE = "everyone";

export const startPicks = (): CalendarPicks => ({
  businessId: null,
  day: null,
  from: null,
  techId: null,
});
/** The day stays; a tech of one business is not in the other. */
export const pickBusiness = (picks: CalendarPicks, businessId: string): CalendarPicks => ({
  ...picks,
  businessId,
  techId: null,
});
export const pickTech = (picks: CalendarPicks, chipId: string): CalendarPicks => ({
  ...picks,
  techId: chipId === EVERYONE ? null : chipId,
});
/** `from` too, so the days stay where they are when midnight passes. */
export const pickDay = (picks: CalendarPicks, day: string, from: string): CalendarPicks => ({
  ...picks,
  day,
  from,
});
/** The arrows: the same weekday, seven days back or ahead. */
export const moveWeek = (
  picks: CalendarPicks,
  shown: { day: string; from: string },
  step: -1 | 1,
): CalendarPicks =>
  pickDay(picks, shiftDay(shown.day, "week", step), shiftDay(shown.from, "week", step));
export const backToToday = (picks: CalendarPicks): CalendarPicks => ({
  ...picks,
  day: null,
  from: null,
});

export const shownDay = (picks: CalendarPicks, now: Date, timeZone: string): string =>
  picks.day ?? businessClock(now, timeZone).day;
export const firstDay = (picks: CalendarPicks, now: Date, timeZone: string): string =>
  picks.from ?? businessClock(now, timeZone).day;

/** The businesses whose every job the person sees, by id. */
const calendarBusinesses = (businesses: BusinessActions): string[] =>
  Object.keys(businesses)
    .filter((id) => businesses[id]?.includes("job.view_all"))
    .sort();

export const canOpenCalendar = (businesses: BusinessActions): boolean =>
  calendarBusinesses(businesses).length > 0;

/** The picked business, or the first one; null: no access to any. */
export function shownBusiness(businesses: BusinessActions, picks: CalendarPicks): string | null {
  const ids = calendarBusinesses(businesses);
  return ids.find((id) => id === picks.businessId) ?? ids[0] ?? null;
}

/** One chip per business, only when there is something to choose. */
export function businessChips(
  businesses: BusinessActions,
  picks: CalendarPicks,
  names: readonly { id: string; name: string }[] | undefined,
): FilterChip[] {
  const ids = calendarBusinesses(businesses);
  if (ids.length < 2) return [];
  const shown = shownBusiness(businesses, picks);
  return ids.map((id, index) => ({
    id,
    label:
      names?.find((one) => one.id === id)?.name ?? t("money.businessNumber", { number: index + 1 }),
    on: id === shown,
  }));
}

/** How often the calendar asks again while it shows (spec: 15 s). */
export const CALENDAR_REFRESH_MS = 15_000;

/** Ask again only while the calendar is on screen, the app is in front and access is not gone. */
export const refreshEvery = (view: {
  appActive: boolean;
  focused: boolean;
  errorCode: string | null;
}): number | false =>
  view.appActive && view.focused && !isGoneCode(view.errorCode) ? CALENDAR_REFRESH_MS : false;
