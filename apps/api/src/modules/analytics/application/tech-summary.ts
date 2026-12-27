// The Per tech sheet of the job list export (F12, B193): built from the same rows as the Jobs
// sheet, so its lines add up to the business totals. Money stays in cents until the cell.
// Spec: agent-os/specs/2026-12-15-1130-export-tech-summary
import type { Cents, JobListItem, JobSearchPage } from "@jovi/shared";
import type { SheetCell } from "./ports";
import { dollars, hasTax, MONEY_FORMAT, REMOVED_PERSON, taxColumns } from "./sheet-cells";

const UNASSIGNED = "Unassigned";

interface TechLine {
  techId: string | null;
  name: string;
  jobs: number;
  done: number;
  canceled: number;
  /** The price before tax, and the tax on top (B721). */
  amountCents: Cents;
  taxCents: Cents;
}

/** Whole cents, half up (cents and done are never negative). */
const averageCents = (cents: Cents, done: number) =>
  Math.floor((2 * cents + done) / (2 * done)) as Cents;

/** The name of a job with no tech; an imported one may have a name from its file (B855). */
const nameWithNoTech = ({ techName }: JobListItem) =>
  techName === null ? UNASSIGNED : `${techName} (imported)`;

/** One line per tech id (two techs may share a name); jobs with no tech have one per name. */
function linesOf(jobs: JobListItem[]): TechLine[] {
  const lines = new Map<string, TechLine>();
  for (const job of jobs) {
    const key = job.techId ?? nameWithNoTech(job);
    const line = lines.get(key) ?? {
      techId: job.techId,
      name: job.techId === null ? nameWithNoTech(job) : (job.techName ?? REMOVED_PERSON),
      jobs: 0,
      done: 0,
      canceled: 0,
      amountCents: 0 as Cents,
      taxCents: 0 as Cents,
    };
    line.jobs += 1;
    if (job.status === "done") {
      line.done += 1;
      line.amountCents = (line.amountCents + (job.amountCents ?? 0)) as Cents;
      line.taxCents = (line.taxCents + (job.taxCents ?? 0)) as Cents;
    }
    if (job.status === "canceled") line.canceled += 1;
    lines.set(key, line);
  }
  return [...lines.values()];
}

/** By name, then tech id; the names of an imported file after them, Unassigned last. */
const byNameThenId = (a: TechLine, b: TechLine) =>
  Number(a.techId === null) - Number(b.techId === null) ||
  Number(a.name === UNASSIGNED) - Number(b.name === UNASSIGNED) ||
  a.name.localeCompare(b.name) ||
  (a.techId ?? "").localeCompare(b.techId ?? "");

const rowOf = (line: TechLine, tax: ReturnType<typeof taxColumns>): SheetCell[] => [
  line.name,
  line.jobs,
  line.done,
  line.canceled,
  dollars(line.amountCents),
  ...tax.cells(line),
  line.done === 0 ? null : dollars(averageCents(line.amountCents, line.done)),
];

/** Per business its tech lines, never added across businesses (ADR 0010). */
export function techSheet(
  items: JobListItem[],
  totals: JobSearchPage["totals"],
  names: ReadonlyMap<string, string> | null,
) {
  const tax = taxColumns(hasTax(items));
  const rows = totals.flatMap(({ businessId }) =>
    linesOf(items.filter((job) => job.businessId === businessId))
      .sort(byNameThenId)
      .map((line) => [
        ...rowOf(line, tax),
        ...(names ? [names.get(businessId) ?? businessId] : []),
      ]),
  );
  return {
    name: "Per tech",
    columns: [
      "Technician",
      "Jobs",
      "Done",
      "Canceled",
      "Amount",
      ...tax.columns,
      "Average",
      ...(names ? ["Business"] : []),
    ],
    rows,
    formats: { Amount: MONEY_FORMAT, ...tax.formats, Average: MONEY_FORMAT },
  };
}
