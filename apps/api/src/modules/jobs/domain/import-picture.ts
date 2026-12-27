// The whole picture of a file: what the page shows at every step, and the jobs to save when
// nothing is open. Spec: agent-os/specs/2026-12-27-0930-import-past-jobs
import { type ImportCheck, type ImportChoices, type ImportPicture, typedPhone } from "@jovi/shared";
import { pickedRows, pickSheets, readColumns } from "./import-columns";
import { matchNames, type Named } from "./import-names";
import { maybeTwice, type PastJob, readRows, type SavedJobKey } from "./import-rows";
import { type FileSheet, isBlank, sameWord } from "./import-values";

/** What the business has now. */
export interface ImportFacts {
  /** The business's own day, YYYY-MM-DD. */
  today: string;
  team: readonly Named[];
  jobTypes: readonly Named[];
  /** Phone numbers that are in Customers already. */
  knownPhones: readonly string[];
  saved: readonly SavedJobKey[];
}

const sum = (values: readonly number[]) => values.reduce((total, one) => total + one, 0);

function checkOf(
  jobs: readonly PastJob[],
  facts: ImportFacts,
  names: Pick<ImportPicture, "techs" | "jobTypes">,
): ImportCheck {
  const byDay = [...jobs].sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0));
  const phones = new Set(jobs.flatMap((job) => job.phone ?? []));
  const known = new Set(facts.knownPhones);
  const months = new Map<string, { jobs: number; chargedCents: number }>();
  for (const job of byDay) {
    const month = months.get(job.day.slice(0, 7)) ?? { jobs: 0, chargedCents: 0 };
    month.jobs++;
    month.chargedCents += job.amountCents;
    months.set(job.day.slice(0, 7), month);
  }
  const kept = jobs.flatMap((job) => job.keptCents ?? []);
  return {
    jobs: jobs.length,
    chargedCents: sum(jobs.map((job) => job.amountCents)),
    keptCents: kept.length > 0 ? sum(kept) : null,
    keptUnknownJobs: jobs.length - kept.length,
    firstDay: byDay[0]?.day ?? "",
    lastDay: byDay.at(-1)?.day ?? "",
    customers: phones.size,
    knownCustomers: [...phones].filter((phone) => known.has(phone)).length,
    jobsWithoutPhone: jobs.filter((job) => job.phone === null).length,
    maybeTwice: maybeTwice(jobs, facts.saved),
    newJobTypes: names.jobTypes.flatMap((one) => (one.jobTypeId === null ? [one.newName] : [])),
    months: [...months].map(([month, one]) => ({ month, ...one })),
    firstJobs: jobs.slice(0, 3).map((job) => ({
      day: job.day,
      customer: job.customer ?? (job.phone && typedPhone(job.phone)),
      jobType: typeNameOf(job, names, facts),
      address: job.address,
      tech: techNameOf(job, names, facts),
      amountCents: job.amountCents,
    })),
  };
}

const typeOf = (job: PastJob, names: Pick<ImportPicture, "jobTypes">) =>
  names.jobTypes.find((one) => sameWord(one.name) === sameWord(job.jobType));

const typeNameOf = (job: PastJob, names: Pick<ImportPicture, "jobTypes">, facts: ImportFacts) => {
  const type = typeOf(job, names);
  return facts.jobTypes.find((one) => one.id === type?.jobTypeId)?.name ?? type?.newName ?? "";
};

/** The team member's name when it was matched, else the name of the file. */
const techNameOf = (job: PastJob, names: Pick<ImportPicture, "techs">, facts: ImportFacts) => {
  if (job.tech === "") return null;
  const matched = names.techs.find((one) => sameWord(one.name) === sameWord(job.tech));
  return facts.team.find((one) => one.id === matched?.techId)?.name ?? job.tech;
};

/** A past job with the names it is saved with. */
export interface JobToSave extends PastJob {
  jobTypeId: string | null;
  /** The type to add, when jobTypeId is null. */
  newTypeName: string | null;
  techName: string | null;
}

export function importPicture(input: {
  fileName: string;
  sheets: readonly FileSheet[];
  choices: ImportChoices;
  facts: ImportFacts;
}): { picture: ImportPicture; jobs: JobToSave[] } {
  const { choices, facts } = input;
  const file = pickSheets(input.sheets, choices.sheets);
  const rows = pickedRows(file);
  const read = readColumns(file.headers, rows, choices);
  const ready = read.problem === null;
  const { jobs, leftOut, notAddingUp, rowsWithDateAbove } = ready
    ? readRows({
        rows,
        places: read,
        dateOrder: read.dateOrder,
        dateFromAbove: choices.dateFromAbove ?? false,
        today: facts.today,
        saved: facts.saved,
      })
    : { jobs: [], leftOut: [], notAddingUp: 0, rowsWithDateAbove: 0 };
  const names = matchNames(jobs, facts, choices);
  const problem =
    read.problem ?? (jobs.length === 0 ? { code: "no_jobs" as const, kind: null } : null);

  const columns = file.headers.flatMap((header, index) => {
    const samples = rows.flatMap((row) => {
      const cell = row.cells[index];
      return cell && !isBlank(cell) ? [cell.text.slice(0, 80)] : [];
    });
    // Nothing in it and no name: Excel only thinks there is a column.
    if (header === "" && samples.length === 0) return [];
    const kind = read.kinds[index] ?? "skip";
    const found = read.findings[index] ?? {
      level: "none",
      code: "not_imported",
      count: null,
      kind: null,
    };
    const adds =
      kind === "kept" && ready && found.level === "ok"
        ? notAddingUp > 0
          ? {
              ...found,
              level: "warning" as const,
              code: "rows_do_not_add_up" as const,
              count: notAddingUp,
            }
          : { ...found, code: "adds_up" as const }
        : found;
    return [{ index, header, samples: samples.slice(0, 3), kind, finding: adds }];
  });

  return {
    picture: {
      fileName: input.fileName,
      rows: rows.length,
      sheets: file.sheets.map((sheet) => ({
        name: sheet.name,
        rows: sheet.rows.length,
        hidden: sheet.hidden,
        sameColumns: sheet.sameColumns,
        picked: sheet.picked,
      })),
      columns,
      dateOrder: read.dateOrder,
      dateQuestion: read.dateQuestion,
      rowsWithDateAbove,
      problem,
      ...names,
      team: [...facts.team],
      businessJobTypes: [...facts.jobTypes],
      check: problem === null ? checkOf(jobs, facts, names) : null,
      leftOut,
    },
    jobs: jobs.map((job) => {
      const type = typeOf(job, names);
      return {
        ...job,
        jobTypeId: type?.jobTypeId ?? null,
        newTypeName: type?.jobTypeId ? null : (type?.newName ?? null),
        techName: techNameOf(job, names, facts),
      };
    }),
  };
}

/** The phones and days of a file, to ask the database about. Null while columns are open. */
export function askedOf(input: { sheets: readonly FileSheet[]; choices: ImportChoices }) {
  const file = pickSheets(input.sheets, input.choices.sheets);
  const rows = pickedRows(file);
  const read = readColumns(file.headers, rows, input.choices);
  if (read.problem !== null) return { phones: [], firstDay: null, lastDay: null };
  const { jobs } = readRows({
    rows,
    places: read,
    dateOrder: read.dateOrder,
    dateFromAbove: input.choices.dateFromAbove ?? false,
    today: "9999-12-31",
    saved: [],
  });
  const days = jobs.map((job) => job.day).sort();
  return {
    phones: [...new Set(jobs.flatMap((job) => job.phone ?? []))],
    firstDay: days[0] ?? null,
    lastDay: days.at(-1) ?? null,
  };
}
