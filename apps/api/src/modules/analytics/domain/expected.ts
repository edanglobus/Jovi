// What booked jobs should add to the money kept this month (B458).
// Spec: agent-os/specs/2026-12-23-0004-owner-insights-api
import type { OwnerInsights } from "@jovi/shared";

/** keptCents: the quoted price less the usual pay; null with no quoted price. */
export interface BookedJob {
  day: number;
  keptCents: number | null;
}

/** Kept so far plus the priced booked jobs, as one number and as a line from today on. */
export function addBooked(input: {
  keptCents: number;
  throughDay: number;
  lastDay: number;
  booked: readonly BookedJob[];
}): {
  expected: NonNullable<OwnerInsights["expected"]>;
  bookedLine: OwnerInsights["keptByDay"]["booked"];
} {
  const { throughDay, lastDay } = input;
  const priced = input.booked.flatMap(({ day, keptCents }) =>
    // A job that should have started before today counts today.
    keptCents === null ? [] : [{ day: Math.max(day, throughDay), keptCents }],
  );
  const keptUpTo = (day: number) =>
    priced
      .filter((job) => job.day <= day)
      .reduce((sum, job) => sum + job.keptCents, input.keptCents);
  return {
    expected: {
      keptCents: keptUpTo(lastDay),
      jobsAdded: priced.length,
      jobsWithoutPrice: input.booked.length - priced.length,
    },
    bookedLine: Array.from({ length: lastDay - throughDay + 1 }, (_, index) => ({
      day: throughDay + index,
      keptCents: keptUpTo(throughDay + index),
    })),
  };
}
