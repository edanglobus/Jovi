// The running totals of a month by day, as lines on one scale: the money an owner kept (B461) and what a
// tech earned (B462). Month words are labels, so no time zone shift.
import { monthBounds } from "../calendar";
import { DEFAULT_LOCALE } from "../constants/locales";

const MONTH_FORMS = {
  long: { month: "long" },
  short: { month: "short" },
  longYear: { month: "long", year: "numeric" },
} as const;

type MonthForm = keyof typeof MONTH_FORMS;
/** A formatter is slow to build, so each is built once, on first use. */
const monthFormats: Partial<Record<MonthForm, Intl.DateTimeFormat>> = {};

/** "October", "Oct" or "October 2026" for "2026-10". */
export const monthWord = (month: string, form: MonthForm = "long"): string => {
  monthFormats[form] ??= new Intl.DateTimeFormat(DEFAULT_LOCALE, {
    ...MONTH_FORMS[form],
    timeZone: "UTC",
  });
  return monthFormats[form].format(new Date(`${month}-01T00:00:00Z`));
};

/** 31 for "2026-12". */
export const lastDayOf = (month: string): number =>
  new Date(Date.parse(monthBounds(month, "UTC").to) - 1).getUTCDate();

export interface RunningChartInput<Row extends { day: number }> {
  month: string;
  /** Null: no month before, so no line of it. */
  monthBefore: string | null;
  isRunning: boolean;
  throughDay: number;
  /** A line with no day is not drawn. */
  days: Record<"month" | "booked" | "before", readonly Row[]>;
  centsOf: (row: Row) => number;
  /** A point in words, read aloud. */
  pointTitle: (cents: number, month: string, day: number) => string;
  words: { booked: string; today: string; dayOfMonth: (month: string, day: number) => string };
}

/** The props of `RunningChart`. A loss takes its line below 0, so 0 is not always the bottom. */
export function runningChart<Row extends { day: number }>(input: RunningChartInput<Row>) {
  const { month, monthBefore, isRunning, throughDay, days, centsOf, pointTitle, words } = input;
  const cents = [...days.month, ...days.booked, ...days.before].map(centsOf);
  const low = Math.min(0, ...cents);
  const high = Math.max(0, ...cents);
  const line = <Look extends "solid" | "dotted" | "thin">(
    id: keyof typeof days,
    of: string,
    label: string,
    look: Look,
  ) => ({
    id,
    label,
    look,
    points: days[id].map((row) => ({
      day: row.day,
      size: high > low ? (centsOf(row) - low) / (high - low) : 0,
      title: pointTitle(centsOf(row), of, row.day),
    })),
  });
  const last = lastDayOf(month);
  return {
    days: last,
    lines: [
      line("month", month, monthWord(month), "solid"),
      line("booked", month, words.booked, "dotted"),
      ...(monthBefore === null
        ? []
        : [line("before", monthBefore, monthWord(monthBefore), "thin")]),
    ].filter(({ points }) => points.length > 0),
    marks: [
      { day: 1, label: words.dayOfMonth(month, 1) },
      ...(isRunning ? [{ day: throughDay, label: words.today, strong: true }] : []),
      { day: last, label: words.dayOfMonth(month, last) },
    ],
  };
}
