// The times New job offers as one press (B908, B907): 4:00 PM today while it is ahead, 8:00 AM tomorrow, and a time
// picked before that is neither. The words are each app's own.
// Spec: agent-os/specs/2026-12-28-1400-servlex-look
import { addDays, businessClock, businessTimeToUtc } from "./calendar";
import type { When } from "./new-job";

const LATER_TODAY = 16 * 60;
const TOMORROW = 8 * 60;

/** What a draft says of When. */
export interface WhenPart {
  when: When;
  scheduledAt: string | null;
}

export interface WhenTime {
  value: "today" | "tomorrow" | "picked";
  scheduledAt: string;
}

/** The first one first. */
export function whenTimes(
  { when, scheduledAt }: WhenPart,
  now: Date,
  timeZone: string,
): WhenTime[] {
  const { day } = businessClock(now, timeZone);
  const at = (value: WhenTime["value"], on: string, minute: number): WhenTime => ({
    value,
    scheduledAt: businessTimeToUtc(on, minute, timeZone).toISOString(),
  });
  const times = [at("today", day, LATER_TODAY), at("tomorrow", addDays(day, 1), TOMORROW)].filter(
    (one) => Date.parse(one.scheduledAt) > now.getTime(),
  );
  const isOwn =
    when !== "now" &&
    scheduledAt !== null &&
    !times.some((one) => Date.parse(one.scheduledAt) === Date.parse(scheduledAt));
  return [...(isOwn ? [{ value: "picked" as const, scheduledAt }] : []), ...times].sort(
    (a, b) => Date.parse(a.scheduledAt) - Date.parse(b.scheduledAt),
  );
}

/** The choice a draft is on; null: a time was asked for and none is picked yet. */
export function pickedWhen(
  times: readonly WhenTime[],
  { when, scheduledAt }: WhenPart,
): "now" | WhenTime["value"] | null {
  if (when === "now") return "now";
  if (scheduledAt === null) return null;
  const at = Date.parse(scheduledAt);
  return times.find((one) => Date.parse(one.scheduledAt) === at)?.value ?? null;
}
