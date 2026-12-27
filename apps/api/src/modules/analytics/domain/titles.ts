// What a card title of the owner's Insights (B458) and of a tech's own pay (B459) may say. Rows come
// in the answer's order, so a tie goes to the first one. A row with fewer than MIN_JOBS_TO_NAME jobs
// is never named.
// Spec: agent-os/specs/2026-12-23-0004-owner-insights-api
import {
  BUSY_BLOCK_HOURS,
  DAY_HOURS,
  MIN_JOBS_TO_NAME,
  type OwnerInsights,
  WEEKDAYS,
} from "@jovi/shared";

export type Title<Card extends { title: unknown } | null> = NonNullable<Card>["title"];
type SameJob = NonNullable<OwnerInsights["nextToTechs"]>["sameJob"];

export const NOT_ENOUGH_JOBS = { kind: "not_enough_jobs" } as const;
export const NO_JOBS = { kind: "no_jobs" } as const;

export const hasEnoughJobs = (row: { jobsDone: number }) => row.jobsDone >= MIN_JOBS_TO_NAME;

/** The first row with the highest score. */
export function topOf<T>(rows: readonly T[], score: (row: T) => number): T | undefined {
  let top: T | undefined;
  for (const row of rows) if (top === undefined || score(row) > score(top)) top = row;
  return top;
}

export function whereMoneyWentTitle(sums: {
  chargedCents: number;
  keptCents: number;
}): Title<OwnerInsights["whereMoneyWent"]> {
  const keptBasisPoints =
    sums.chargedCents > 0 ? Math.round((sums.keptCents * 10_000) / sums.chargedCents) : 0;
  return keptBasisPoints > 0 ? { kind: "kept_share", keptBasisPoints } : { kind: "nothing_kept" };
}

/** The day or month with the most money, above 0; the latest on a tie. Rows come oldest first. */
export function bestTime<T extends { jobsDone: number }>(
  rows: readonly T[],
  money: (row: T) => number,
): T | null {
  const top = topOf(rows.toReversed(), money);
  return top && money(top) > 0 && hasEnoughJobs(top) ? top : null;
}

export const bestMonth = (
  months: readonly {
    month: string;
    jobsDone: number;
    keptCents: number;
    keptUnknownJobs?: number | undefined;
  }[],
): string | null =>
  // A month whose money is only partly known could be the best one.
  months.some((row) => row.keptUnknownJobs)
    ? null
    : (bestTime(months, (row) => row.keptCents)?.month ?? null);

interface KeptRow {
  jobsDone: number;
  keptCents: number;
  /** Imported jobs with no word on what was kept: not in keptCents. */
  keptUnknownJobs?: number | undefined;
}
const keptJobs = (row: KeptRow) => row.jobsDone - (row.keptUnknownJobs ?? 0);
const keptPerJob = (row: KeptRow) => row.keptCents / keptJobs(row);

/**
 * Rows: most kept first. null: no type kept more than 0. The best per job is named only when it is
 * clearly another type.
 */
export function jobTypesTitle(
  rows: readonly (KeptRow & { jobTypeId: string })[],
): Title<OwnerInsights["jobTypes"]> {
  const mostKept = topOf(rows, (row) => row.keptCents);
  if (!mostKept) return NO_JOBS;
  if (mostKept.keptCents <= 0) return null;
  if (!hasEnoughJobs(mostKept)) return NOT_ENOUGH_JOBS;
  const isKnownEnough = (row: KeptRow) => hasEnoughJobs({ jobsDone: keptJobs(row) });
  const bestPerJob = topOf(rows.filter(isKnownEnough), keptPerJob) ?? mostKept;
  const timesTenths = Math.round((keptPerJob(bestPerJob) * 10) / keptPerJob(mostKept));
  // Under 1.1 times is the same money to a reader. The most kept type itself is exactly 1.0.
  if (timesTenths < 11) return { kind: "most_kept", mostKeptId: mostKept.jobTypeId };
  return {
    kind: "most_kept_and_best_per_job",
    mostKeptId: mostKept.jobTypeId,
    bestPerJobId: bestPerJob.jobTypeId,
    timesTenths,
  };
}

export function techsTitle(
  rows: readonly { techId: string | null; jobsDone: number; chargedCents: number }[],
): Title<OwnerInsights["techs"]> {
  const withJobs = rows.filter((row) => row.jobsDone > 0);
  if (withJobs.length === 0) return NO_JOBS;
  const techs = withJobs.flatMap((row) =>
    row.techId === null ? [] : [{ ...row, techId: row.techId }],
  );
  const mostCharged = topOf(techs, (row) => row.chargedCents);
  if (!mostCharged) return NOT_ENOUGH_JOBS;
  if (techs.length === 1) return { kind: "one_tech", techId: mostCharged.techId };
  if (!hasEnoughJobs(mostCharged)) return NOT_ENOUGH_JOBS;
  const biggestAverage =
    topOf(techs.filter(hasEnoughJobs), (row) => row.chargedCents / row.jobsDone) ?? mostCharged;
  return {
    kind: "most_charged",
    techId: mostCharged.techId,
    biggestAverageTechId: biggestAverage.techId,
  };
}

/** The job type where this tech's average price is furthest from the others', above or below. */
export function sameJobTitle(
  rows: readonly Pick<
    SameJob["rows"][number],
    "jobTypeId" | "averageCents" | "othersAverageCents" | "isTooFew"
  >[],
): SameJob["title"] {
  if (rows.length === 0) return NO_JOBS;
  const compared = rows.flatMap((row) =>
    row.isTooFew || row.othersAverageCents === null
      ? []
      : [{ jobTypeId: row.jobTypeId, difference: row.averageCents - row.othersAverageCents }],
  );
  const furthest = topOf(compared, (row) => Math.abs(row.difference));
  if (!furthest) return NOT_ENOUGH_JOBS;
  if (furthest.difference === 0) return { kind: "same_price" };
  return {
    kind: furthest.difference > 0 ? "charges_more" : "charges_less",
    jobTypeId: furthest.jobTypeId,
    differenceCents: Math.abs(furthest.difference),
  };
}

export interface BusyBlock {
  weekday: number;
  startHour: number;
  jobs: number;
  /** The part closed in the asked month. */
  jobsInMonth: number;
}

/**
 * The two touching blocks of one day with the most jobs. A tie: more jobs in the asked month, then
 * the first day from Monday, then the earliest.
 */
export function busiestTime(blocks: readonly BusyBlock[]): Title<OwnerInsights["busyHours"]> {
  if (!blocks.some((block) => block.jobs > 0)) return NO_JOBS;
  const hours = 2 * BUSY_BLOCK_HOURS;
  const times = Array.from({ length: WEEKDAYS }, (_, index) => (index + 1) % WEEKDAYS).flatMap(
    (weekday) =>
      Array.from({ length: (DAY_HOURS - hours) / BUSY_BLOCK_HOURS + 1 }, (_, index) => {
        const fromHour = index * BUSY_BLOCK_HOURS;
        const inside = blocks.filter(
          (block) =>
            block.weekday === weekday &&
            block.startHour >= fromHour &&
            block.startHour < fromHour + hours,
        );
        return {
          weekday,
          fromHour,
          toHour: fromHour + hours,
          jobs: inside.reduce((sum, block) => sum + block.jobs, 0),
          jobsInMonth: inside.reduce((sum, block) => sum + block.jobsInMonth, 0),
        };
      }),
  );
  const most = Math.max(...times.map((time) => time.jobs));
  const busiest = topOf(
    times.filter((time) => time.jobs === most),
    (time) => time.jobsInMonth,
  );
  return busiest && busiest.jobs >= MIN_JOBS_TO_NAME
    ? { kind: "busiest", ...busiest }
    : NOT_ENOUGH_JOBS;
}

/** null: no named area kept more than 0. */
export function areasTitle(
  rows: readonly { area: string | null; jobsDone: number; keptCents: number }[],
): Title<OwnerInsights["areas"]> {
  if (rows.length === 0) return NO_JOBS;
  const named = rows.flatMap((row) => (row.area === null ? [] : [{ ...row, area: row.area }]));
  const top = topOf(named, (row) => row.keptCents);
  if (top && top.keptCents <= 0) return null;
  return top && hasEnoughJobs(top)
    ? { kind: "most_kept", area: top.area, keptCents: top.keptCents }
    : NOT_ENOUGH_JOBS;
}

export function leadSourcesTitle(
  rows: readonly Pick<OwnerInsights["leadSources"]["rows"][number], "leadSource" | "jobsDone">[],
): Title<OwnerInsights["leadSources"]> {
  if (rows.length === 0) return NO_JOBS;
  const named = rows.flatMap((row) =>
    row.leadSource === null ? [] : [{ jobsDone: row.jobsDone, leadSource: row.leadSource }],
  );
  const top = topOf(named, (row) => row.jobsDone);
  return top && hasEnoughJobs(top)
    ? { kind: "most_jobs", leadSource: top.leadSource, jobs: top.jobsDone }
    : NOT_ENOUGH_JOBS;
}
