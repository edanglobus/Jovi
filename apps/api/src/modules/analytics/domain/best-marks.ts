// Which numbers of the techs table are marked as the best of their column (B458).
// Spec: agent-os/specs/2026-12-23-0004-owner-insights-api
import { MIN_JOBS_TO_NAME, techBestColumns } from "@jovi/shared";

type Column = (typeof techBestColumns)[number];

export interface TechNumbers {
  /** null: jobs closed with no tech. Never marked. */
  techId: string | null;
  jobsDone: number;
  averageCents: number | null;
  jobsCanceled: number;
  keptCents: number;
}

/** Each column as "more is better". */
const scores: Record<Column, (row: TechNumbers) => number> = {
  jobs: (row) => row.jobsDone,
  average: (row) => row.averageCents ?? 0,
  canceled: (row) => -row.jobsCanceled,
  kept: (row) => row.keptCents,
};

/**
 * The marks of each row, in the rows' order. Compares techs with enough jobs to be named, 2 or
 * more of them; a tie marks each, and a column where all are equal marks none.
 */
export function bestMarks(rows: readonly TechNumbers[]): Column[][] {
  const canBeMarked = (row: TechNumbers) => row.techId !== null && row.jobsDone >= MIN_JOBS_TO_NAME;
  const compared = rows.filter(canBeMarked);
  if (compared.length < 2) return rows.map(() => []);

  const best = new Map<Column, number>();
  for (const column of techBestColumns) {
    const values = compared.map(scores[column]);
    const most = Math.max(...values);
    if (values.some((value) => value !== most)) best.set(column, most);
  }
  // Kept 0 or less is not a best. Kept is also a total: when a tech with too few jobs kept more,
  // marking the second would be false.
  const mostKept = best.get("kept");
  if (
    mostKept !== undefined &&
    (mostKept <= 0 || rows.some((r) => r.techId !== null && r.keptCents > mostKept))
  ) {
    best.delete("kept");
  }
  return rows.map((row) =>
    canBeMarked(row)
      ? techBestColumns.filter((column) => best.get(column) === scores[column](row))
      : [],
  );
}
