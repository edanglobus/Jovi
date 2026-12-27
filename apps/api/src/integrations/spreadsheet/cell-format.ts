// What a number in an .xlsx cell stands for: Excel keeps days, times and percents as plain numbers, and
// only the cell's format tells them apart.
import type { ReadCell } from "./port";

export type NumberKind = "number" | "date" | "time" | "percent";

/** The formats Excel has built in and never writes down. */
const BUILT_IN: readonly { kind: NumberKind; from: number; to: number }[] = [
  { kind: "percent", from: 9, to: 10 },
  { kind: "date", from: 14, to: 17 },
  { kind: "time", from: 18, to: 21 },
  { kind: "date", from: 22, to: 22 },
  { kind: "date", from: 27, to: 31 },
  { kind: "date", from: 36, to: 36 },
  { kind: "time", from: 45, to: 47 },
  { kind: "date", from: 50, to: 58 },
];

/** Excel's own limit. A longer code is no format, and slow to look through. */
const MAX_CODE = 255;

/** By the format's id, or its code when the file has one. */
export function kindOfFormat(id: number, code: string | undefined): NumberKind {
  if (code === undefined) {
    return BUILT_IN.find((one) => id >= one.from && id <= one.to)?.kind ?? "number";
  }
  // Words in quotes, colors and money signs in brackets, and single marked letters are not the format.
  const bare = (code.slice(0, MAX_CODE).split(";")[0] ?? "")
    .replace(/"[^"]*"/g, "")
    .replace(/\[(?!h+\]|m+\]|s+\])[^\]]*\]/gi, "")
    .replace(/[\\_*]./g, "")
    .replace(/general|am\/pm|a\/p/gi, "");
  if (bare.includes("%")) return "percent";
  if (/[dy]/i.test(bare)) return "date";
  if (/[hs]/i.test(bare)) return "time";
  return /m/i.test(bare) ? "date" : "number";
}

const DAY_MS = 86_400_000;
const DAY_ZERO = Date.UTC(1899, 11, 30);
/** Files from old Macs count from 1904. */
const DAYS_TO_1904 = 1_462;
const LAST_DAY = 2_958_465;

export const cellOfDay = (iso: string): ReadCell => ({ text: iso, day: iso });
const cellOfNumber = (number: number): ReadCell => ({
  text: String(Number(number.toPrecision(15))),
  number,
});

function timeText(number: number): string {
  const minutes = Math.round((number % 1) * 1_440) % 1_440;
  const hour = Math.floor(minutes / 60);
  const two = String(minutes % 60).padStart(2, "0");
  return `${hour % 12 || 12}:${two} ${hour < 12 ? "AM" : "PM"}`;
}

export function cellOfFormat(number: number, kind: NumberKind, from1904: boolean): ReadCell {
  // A percent is not a sum of money: with no `number`, no price can be read in it.
  if (kind === "percent") return { text: `${Number((number * 100).toPrecision(12))}%` };
  if (kind === "time" && number >= 0 && number < 1) return { text: timeText(number) };
  const days = number + (from1904 ? DAYS_TO_1904 : 0);
  if (kind !== "date" || days < 1 || days > LAST_DAY) return cellOfNumber(number);
  return cellOfDay(new Date(DAY_ZERO + Math.floor(days) * DAY_MS).toISOString().slice(0, 10));
}
