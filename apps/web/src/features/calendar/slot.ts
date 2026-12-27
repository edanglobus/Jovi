// The Day grid's empty half hours, and one as New job gets it (B536).
// Spec: agent-os/specs/2026-12-23-1932-calendar-empty-slot
import { addDays, businessClock, businessTimeToUtc, type Calendar } from "@jovi/shared";
import type { NewJobSlot } from "../ui";
import { gridHours } from "./calendar";

export const SLOT_MINUTES = 30;

type Span = { startMinute: number; minutes: number };
export type HalfHour = { startMinute: number; scheduledAt: string };

/** The grid's half hours that did not start yet, on the business's clock. */
export function halfHoursAhead(
  { from: day, timeZone }: Pick<Calendar, "from" | "timeZone">,
  hours: { from: number; to: number },
  now: Date,
): HalfHour[] {
  const count = ((hours.to - hours.from) * 60) / SLOT_MINUTES;
  return Array.from({ length: count }, (_, i) => {
    const startMinute = hours.from * 60 + i * SLOT_MINUTES;
    return { startMinute, at: businessTimeToUtc(day, startMinute, timeZone) };
  })
    .filter(
      ({ startMinute, at }) =>
        at.getTime() > now.getTime() &&
        // The hour the clocks skip in spring is no time to book.
        businessClock(at, timeZone).minute === startMinute,
    )
    .map(({ startMinute, at }) => ({ startMinute, scheduledAt: at.toISOString() }));
}

/** The last day shown still has a half hour to book. */
export const hasTimeAhead = (calendar: Calendar, now: Date): boolean =>
  halfHoursAhead(
    { from: addDays(calendar.from, calendar.days - 1), timeZone: calendar.timeZone },
    gridHours(calendar, now),
    now,
  ).length > 0;

/** Without the half hours a job touches, a canceled one too: its block is drawn there. */
export const freeHalfHours = (halfHours: readonly HalfHour[], blocks: readonly Span[]) =>
  halfHours.filter(
    ({ startMinute }) =>
      !blocks.some(
        (one) =>
          one.startMinute < startMinute + SLOT_MINUTES &&
          one.startMinute + one.minutes > startMinute,
      ),
  );

/** What a press may do; null: this person can't start a job here, so there are no slots. */
export type SlotActions = {
  businessId: string;
  /** Without `job.assign` the column's tech is left out. */
  canAssign: boolean;
  onPick: (slot: NewJobSlot) => void;
} | null;
