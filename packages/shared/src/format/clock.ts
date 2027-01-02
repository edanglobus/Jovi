// The one place that words a clock: AM/PM or 24-hour (B1040), the person's own choice on this device.
// Spec: agent-os/specs/2027-01-02-1000-clock-choice. The API never sets it, so emails and pages stay AM/PM.
import { createChoiceStore, type KeptWords } from "../choice-store";

export const CLOCK_CHOICES = ["12", "24"] as const;
export type ClockChoice = (typeof CLOCK_CHOICES)[number];

/** The saved word as a choice; one this version does not know is AM/PM. */
const clockChoiceOf = (saved: string | null): ClockChoice =>
  CLOCK_CHOICES.find((choice) => choice === saved) ?? "12";

let shown: ClockChoice = "12";

export const isClock24 = (): boolean => shown === "24";

/** The device's saved clock. Every time follows it from now on: make it before the first page is drawn. */
export function createClockStore(storage: KeptWords) {
  const store = createChoiceStore<ClockChoice>(storage, "jovi.clock", clockChoiceOf);
  shown = store.choice();
  return {
    ...store,
    pick(next: ClockChoice) {
      shown = next;
      store.pick(next);
    },
  };
}

const NOON = 12;
const DAY_HOURS = 24;
const two = (value: number) => String(value).padStart(2, "0");

/** A wall time in two parts: "2:40" and "PM", or "14:40" and no half. */
function partsOf(minuteOfDay: number): { time: string; half: "AM" | "PM" | null } {
  const hour = Math.floor(minuteOfDay / 60) % DAY_HOURS;
  const minute = two(minuteOfDay % 60);
  if (isClock24()) return { time: `${two(hour)}:${minute}`, half: null };
  return { time: `${hour % NOON || NOON}:${minute}`, half: hour < NOON ? "AM" : "PM" };
}

/** "2:40 PM" or "14:40" from minutes since midnight. */
export function minuteText(minuteOfDay: number): string {
  const { time, half } = partsOf(minuteOfDay);
  return half ? `${time} ${half}` : time;
}

/** "2:40" or "14:40", where the place says which half of the day it is. */
export const shortMinuteText = (minuteOfDay: number): string => partsOf(minuteOfDay).time;

/** "2 PM" or "14:00". 24 is the midnight after the day. */
export const hourText = (hour: number): string => minuteText(hour * 60).replace(":00 ", " ");

/** The ends of whole hours: "4" and "8 PM", "11 AM" and "1 PM", or "16:00" and "20:00". */
export function hourSpan(from: number, to: number): { from: string; to: string } {
  const [start = "", startHalf] = hourText(from).split(" ");
  const [, endHalf] = hourText(to).split(" ");
  return { from: startHalf === endHalf ? start : hourText(from), to: hourText(to) };
}
