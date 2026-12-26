// Who is off on a day (B624): the one rule for the Team list, the calendar and every list of techs.
// Spec: agent-os/specs/2026-12-26-0100-team-notes-days-off

import { DEFAULT_LOCALE } from "./constants/locales";
import type { TimeOff } from "./contract/team";
import { dateTimeFormat } from "./format/kept-formats";

/** The person's days off that `day` ("yyyy-mm-dd" of the business) is in; null when they work. */
export const offOn = (timeOff: readonly TimeOff[], userId: string, day: string): TimeOff | null =>
  timeOff.find((one) => one.userId === userId && one.firstDay <= day && day <= one.lastDay) ?? null;

/** The person's days off that touch the days from `from` to `to`, both included. */
export const offWithin = (
  timeOff: readonly TimeOff[],
  userId: string,
  { from, to }: { from: string; to: string },
): TimeOff[] =>
  timeOff.filter((one) => one.userId === userId && one.firstDay <= to && one.lastDay >= from);

/** "Dec 28" for "2026-12-28", whatever the phone's or browser's zone. */
export const offDayText = (day: string): string =>
  dateTimeFormat(DEFAULT_LOCALE, {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${day}T00:00:00Z`));
