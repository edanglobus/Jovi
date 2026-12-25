// Picks a job's day and time as a person does (B625): the month of the day field, the list of times.
// The tests say "2026-12-19" and "14:00". Never shipped.
import { act } from "react";

const pad = (value: number) => String(value).padStart(2, "0");
/** The option of "14:00" is its minutes since midnight. */
const minutesOf = (time: string) => String(Number(time.slice(0, 2)) * 60 + Number(time.slice(3)));
export const timeOf = (minutes: string): string =>
  minutes === "" ? "" : `${pad(Math.floor(Number(minutes) / 60))}:${pad(Number(minutes) % 60)}`;

type Press = (target: HTMLElement | null | undefined) => Promise<void>;

/** Opens the month and goes on to the one with the day. */
export async function pickDay(field: HTMLElement | null, day: string, press: Press) {
  await press(field);
  const find = () => document.querySelector<HTMLElement>(`[data-day="${day}"]`);
  for (let months = 0; !find() && months < 12; months++) {
    await press(document.querySelector<HTMLElement>('[aria-label="Later month"]'));
  }
  await press(find());
}

export async function pickTime(
  list: HTMLElement | null,
  time: string,
  settle: () => Promise<void>,
) {
  const select = list as HTMLSelectElement | null;
  const value = minutesOf(time);
  if (!select || ![...select.options].some((one) => one.value === value)) {
    throw new Error(`no ${time} to pick`);
  }
  act(() => {
    select.value = value;
    select.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await settle();
}
