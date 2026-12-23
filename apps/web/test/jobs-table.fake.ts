// Test builders for the Jobs table's answers (`searchJobsTable`, B345), typed by the contract.
// Never shipped; lives outside src/ with the other test helpers.
import {
  businessClock,
  type JobListItem,
  type JobsTablePage,
  type JobsTableRow,
} from "@jovi/shared";

export const CHICAGO = "America/Chicago";

type Group = JobsTablePage["groups"][number];
type RowParts = JobListItem & Partial<JobsTableRow>;

const isOpen = (row: JobsTableRow) => row.status !== "done" && row.status !== "canceled";
const paidOf = (row: JobsTableRow) => (row.status === "done" ? (row.amountCents ?? 0) : 0);
const quotedOf = (row: JobsTableRow) => (isOpen(row) ? (row.quotedPriceCents ?? 0) : 0);
const sum = (rows: JobsTableRow[], of: (row: JobsTableRow) => number) =>
  rows.reduce((all, row) => all + of(row), 0);

/** A list item as a table row: nothing to do, no quote, on its business day. */
export const tableRow = (item: RowParts, timeZone = CHICAGO): JobsTableRow => ({
  day: businessClock(new Date(item.start ?? Date.now()), timeZone).day,
  quotedPriceCents: null,
  needsYou: null,
  lateSince: null,
  techPhone: null,
  ...item,
});

function groupsOf(rows: JobsTableRow[]): Group[] {
  const days = [...new Set(rows.map((row) => (row.needsYou ? null : row.day)))];
  return days.map((day) => {
    const held = rows.filter((row) => (row.needsYou ? null : row.day) === day);
    return { day, jobs: held.length, totalCents: sum(held, paidOf) + sum(held, quotedOf) };
  });
}

/** One page as the API answers it: groups, totals and counts come from the rows unless given. */
export function tablePage(
  items: RowParts[],
  parts: Partial<Omit<JobsTablePage, "items" | "totals">> & {
    totals?: Partial<JobsTablePage["totals"]>;
  } = {},
): JobsTablePage {
  const timeZone = parts.timeZone ?? CHICAGO;
  const rows = items.map((item) => tableRow(item, timeZone));
  const paidCents = sum(rows, paidOf);
  const stillToDoCents = sum(rows, quotedOf);
  const { totals, ...rest } = parts;
  const jobs = totals?.jobs ?? rows.length;
  return {
    items: rows,
    nextCursor: null,
    timeZone,
    today: businessClock(new Date(), timeZone).day,
    groups: groupsOf(rows),
    needsYouJobs: rows.filter((row) => row.needsYou !== null).length,
    // A business with a job, unless the test says it has none.
    allJobs: Math.max(jobs, 1),
    ...rest,
    totals: { jobs, totalCents: paidCents + stillToDoCents, paidCents, stillToDoCents, ...totals },
  };
}
