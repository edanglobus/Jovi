// A tap on empty Day view space: the slot sheet's time and tech, then New job (F11).
// Spec: agent-os/specs/2026-12-15-0110-calendar-slot-new-job
import {
  businessClock,
  businessTimeToUtc,
  type Calendar,
  DEFAULT_LOCALE,
  formatDate,
  placeBlock,
} from "@jovi/shared";
import { t } from "../../i18n";
import { dayTitle } from "./calendar";

/** Slots start on the half hour. */
export const SLOT_MINUTES = 30;

export interface Slot {
  businessId: string;
  /** UTC start. */
  scheduledAt: string;
  /** null: Unassigned column, or no `job.assign` here. */
  techId: string | null;
  techName: string | null;
}

/**
 * The slot under a tap, or null when no sheet opens: no `job.create` in this business, a tap on a
 * job block, or a start that has passed. Without `job.assign` the slot has no tech.
 */
export function slotFromTap(tap: {
  calendar: Calendar;
  businessId: string;
  /** The tapped column: null = Unassigned. */
  techId: string | null;
  /** Minutes since the shown day's business midnight. */
  minute: number;
  now: Date;
  actions: readonly string[];
}): Slot | null {
  const { calendar, techId, minute } = tap;
  if (!tap.actions.includes("job.create")) return null;
  const onBlock = calendar.jobs.some((job) => {
    if (job.techId !== techId) return false;
    const block = placeBlock(job, calendar.from, calendar.timeZone);
    return minute >= block.startMinute && minute < block.startMinute + block.minutes;
  });
  if (onBlock) return null;
  const start = Math.floor(minute / SLOT_MINUTES) * SLOT_MINUTES;
  const scheduledAt = businessTimeToUtc(calendar.from, start, calendar.timeZone);
  if (scheduledAt.getTime() <= tap.now.getTime()) return null;
  const tech = tap.actions.includes("job.assign")
    ? calendar.techs.find((one) => one.id === techId)
    : undefined;
  return {
    businessId: tap.businessId,
    scheduledAt: scheduledAt.toISOString(),
    techId: tech?.id ?? null,
    techName: tech?.name ?? null,
  };
}

/** "6:00 PM" in the business zone (plain spaces, whatever the phone's Intl gives). */
const timeText = (at: string, timeZone: string) =>
  formatDate(at, { locale: DEFAULT_LOCALE, timeZone, show: "time" }).replace(/\s/g, " ");

/** The sheet's words: title, chips (time, then tech) and button. */
export function slotSheet(
  slot: Slot,
  where: { now: Date; timeZone: string },
): { title: string; chips: string[]; button: string } {
  const time = timeText(slot.scheduledAt, where.timeZone);
  const day = businessClock(new Date(slot.scheduledAt), where.timeZone).day;
  const today = businessClock(where.now, where.timeZone).day;
  const timeChip =
    day === today
      ? t("calendar.slot.today", { time })
      : t("calendar.slot.onDay", { day: dayTitle(day), time });
  return slot.techName
    ? {
        title: t("calendar.slot.titleWithTech", { time, name: slot.techName }),
        chips: [timeChip, slot.techName],
        button: t("calendar.slot.review"),
      }
    : {
        title: t("calendar.slot.title", { time }),
        chips: [timeChip],
        button: t("calendar.slot.review"),
      };
}

/** New job's route params; the tech only when the slot has one. */
export function newJobParams(slot: Slot): Record<string, string> {
  const params: Record<string, string> = {
    businessId: slot.businessId,
    scheduledAt: slot.scheduledAt,
  };
  if (slot.techId && slot.techName) {
    params.techId = slot.techId;
    params.techName = slot.techName;
  }
  return params;
}
