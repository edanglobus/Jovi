// Customers who come back (B464): the share of past customers, who came back after a first job, and
// what the titles may say. A row with fewer than MIN_JOBS_TO_NAME jobs is never named.
// Spec: agent-os/specs/2026-12-23-0007-returning-customers-api
import { MIN_JOBS_TO_NAME, type ReturningCustomers } from "@jovi/shared";
import { byText, inOrder, mostFirst, nullLast } from "./in-order";
import { share } from "./numbers";
import { NO_JOBS, NOT_ENOUGH_JOBS, type Title, topOf } from "./titles";

type Rate = ReturningCustomers["comeBackRate"];

/** Done jobs of past customers and of new ones. */
export interface JobsByCustomer {
  cameBack: number;
  new: number;
}

/** First jobs of one job type or tech; id null: no tech. */
export interface FirstJobs {
  id: string | null;
  name: string | null;
  firstJobs: number;
  cameBack: number;
}
type Rated<Row> = Row & { rateBasisPoints: number };

export function shareTitle(
  jobs: JobsByCustomer,
  before: JobsByCustomer | null,
): Title<ReturningCustomers["newAndReturning"]> {
  const all = jobs.cameBack + jobs.new;
  if (all === 0) return NO_JOBS;
  if (all < MIN_JOBS_TO_NAME) return NOT_ENOUGH_JOBS;
  return {
    kind: "share",
    shareBasisPoints: rateOf(jobs.cameBack, all) ?? 0,
    against: against(jobs, before),
  };
}

const wholePercent = (jobs: JobsByCustomer) =>
  share(jobs.cameBack * 100, jobs.cameBack + jobs.new) ?? 0;

/** Compared in whole percents, as a reader sees them: 22.99 and 22.64 are both 23. */
function against(jobs: JobsByCustomer, before: JobsByCustomer | null) {
  if (before === null || before.cameBack + before.new < MIN_JOBS_TO_NAME) return null;
  const [now, then] = [wholePercent(jobs), wholePercent(before)];
  return now > then ? "more" : now < then ? "fewer" : "same";
}

/** Basis points, half up; null with nothing to divide by. */
export const rateOf = (cameBack: number, all: number) => share(cameBack * 10_000, all);

/** Highest rate first, then most first jobs, name, id. No tech last. */
export const comeBackRows = <Row extends FirstJobs>(rows: readonly Row[]): Rated<Row>[] =>
  inOrder(
    rows.map((row) => ({ ...row, rateBasisPoints: rateOf(row.cameBack, row.firstJobs) ?? 0 })),
    nullLast((row) => row.id),
    mostFirst((row) => row.rateBasisPoints),
    mostFirst((row) => row.firstJobs),
    byText((row) => row.name),
    byText((row) => row.id),
  );

/** The row to name; null: nobody came back. Rows as comeBackRows orders them. */
function bestOf<Row extends FirstJobs>(rows: readonly Rated<Row>[]) {
  const withReturns = rows.filter((row) => row.rateBasisPoints > 0);
  if (withReturns.length === 0) return null;
  return (
    topOf(
      withReturns.filter((row) => row.firstJobs >= MIN_JOBS_TO_NAME),
      (row) => row.rateBasisPoints,
    ) ?? NOT_ENOUGH_JOBS
  );
}

export function jobTypesTitle(
  rows: readonly Rated<FirstJobs & { id: string }>[],
): Title<Rate["jobTypes"]> {
  if (rows.length === 0) return NO_JOBS;
  const best = bestOf(rows);
  if (best === null || "kind" in best) return best;
  return { kind: "comes_back_most", jobTypeId: best.id, rateBasisPoints: best.rateBasisPoints };
}

export function techsTitle(rows: readonly Rated<FirstJobs>[]): Title<Rate["techs"]> {
  if (rows.length === 0) return NO_JOBS;
  const techs = rows.flatMap((row) => (row.id === null ? [] : [{ ...row, id: row.id }]));
  const [only] = techs;
  if (!only) return bestOf(rows) === null ? null : NOT_ENOUGH_JOBS;
  const best = bestOf(techs);
  if (best === null) return null;
  if (techs.length === 1) return { kind: "one_tech", techId: only.id };
  return "kind" in best ? best : { kind: "comes_back_most", techId: best.id };
}
