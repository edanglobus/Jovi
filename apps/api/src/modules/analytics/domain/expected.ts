// What booked jobs should add this month to the money kept (B458) or earned (B459).
// Spec: agent-os/specs/2026-12-23-0004-owner-insights-api
import type { OwnerInsights } from "@jovi/shared";

/** cents: what the job should add; null with no quoted price. */
export interface BookedJob {
  day: number;
  cents: number | null;
}
export type MoneyDay = { day: number; cents: number };

/** The money so far plus the priced booked jobs, as one number and as a line from today on. */
export function addBooked(input: {
  cents: number;
  throughDay: number;
  lastDay: number;
  booked: readonly BookedJob[];
}): {
  expected: Omit<NonNullable<OwnerInsights["expected"]>, "keptCents"> & { cents: number };
  bookedLine: MoneyDay[];
} {
  const { throughDay, lastDay } = input;
  const priced = input.booked.flatMap(({ day, cents }) =>
    // A job that should have started before today counts today.
    cents === null ? [] : [{ day: Math.max(day, throughDay), cents }],
  );
  const upTo = (day: number) =>
    priced.filter((job) => job.day <= day).reduce((sum, job) => sum + job.cents, input.cents);
  return {
    expected: {
      cents: upTo(lastDay),
      jobsAdded: priced.length,
      jobsWithoutPrice: input.booked.length - priced.length,
    },
    bookedLine: Array.from({ length: lastDay - throughDay + 1 }, (_, index) => ({
      day: throughDay + index,
      cents: upTo(throughDay + index),
    })),
  };
}
