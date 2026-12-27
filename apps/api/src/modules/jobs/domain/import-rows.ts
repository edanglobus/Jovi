// Turns the rows of the file into past jobs, or says why a row stays out. The amounts are the
// file's own: they are checked against each other and never split again.
// Spec: agent-os/specs/2026-12-27-0930-import-past-jobs
import {
  type ImportDateOrder,
  type ImportKind,
  type ImportLeftOut,
  type ImportRowReason,
  importFixReasons,
} from "@jovi/shared";
import { MONEY_KINDS, SAYS_WHAT } from "./import-columns";
import {
  centsOf,
  dayOf,
  type FileCell,
  type FileRow,
  isBlank,
  phoneOf,
  sameWord,
  swappedDay,
} from "./import-values";

export interface PastJob {
  sheet: string;
  row: number;
  day: string;
  amountCents: number;
  quotedCents: number | null;
  /** The tech's side: their pay, with their own parts in it. Null: the file doesn't say. */
  techShareCents: number | null;
  /** Null: the file doesn't say. */
  partsCents: number | null;
  partsBy: "business" | "tech";
  /** What the business kept after parts and the tech's pay. Null: the file doesn't say. */
  keptCents: number | null;
  phone: string | null;
  customer: string | null;
  address: string | null;
  /** As the file has them, "" for none. */
  jobType: string;
  tech: string;
  notes: string | null;
}

export interface SavedJobKey {
  day: string;
  amountCents: number;
  phone: string | null;
  customer: string | null;
  address: string | null;
}

type Visit = SavedJobKey & { jobType?: string };
/** "88 Elm" of an address: one file writes the city, another doesn't. */
const doorOf = (address: string | null) =>
  sameWord(
    (address ?? "")
      .split(/[\s,]+/)
      .slice(0, 2)
      .join(" "),
  );
/** What we compare a visit by, read once. */
const visitOf = (job: Visit) => ({
  phone: job.phone,
  name: sameWord(job.customer ?? ""),
  door: doorOf(job.address),
  type: sameWord(job.jobType ?? ""),
});
type VisitKey = ReturnType<typeof visitOf>;

const differ = (a: string, b: string) => a !== "" && b !== "" && a !== b;
/** One customer, one door, one kind of job. A phone number says more than a name. */
function sameVisit(a: VisitKey, b: VisitKey): boolean {
  if (differ(a.door, b.door) || differ(a.type, b.type)) return false;
  if (a.phone && b.phone) return a.phone === b.phone;
  if (a.name !== "" && b.name !== "") return a.name === b.name;
  return a.door !== "" && a.door === b.door;
}
/** The row says neither who nor where, and two such rows can be two real jobs. */
const isNameless = (visit: VisitKey) => !visit.phone && visit.name === "" && visit.door === "";

const groupBy = <T>(all: readonly T[], keyOf: (one: T) => string) => {
  const groups = new Map<string, T[]>();
  for (const one of all) {
    const group = groups.get(keyOf(one));
    if (group) group.push(one);
    else groups.set(keyOf(one), [one]);
  }
  return groups;
};

export interface MaybeTwice {
  row: number;
  day: string;
  customer: string | null;
  amountCents: number;
  savedAmountCents: number;
}
/** The same customer on the same day, with another price than the one saved: the person decides. */
export function maybeTwice(jobs: readonly PastJob[], saved: readonly SavedJobKey[]): MaybeTwice[] {
  const byDay = groupBy(
    saved.map((job) => ({ ...job, visit: visitOf(job) })),
    (job) => job.day,
  );
  return jobs.flatMap((job) => {
    const visit = visitOf(job);
    const found = byDay.get(job.day)?.find((one) => sameVisit(one.visit, visit));
    if (!found) return [];
    const { row, day, customer, phone, amountCents } = job;
    return [
      { row, day, customer: customer ?? phone, amountCents, savedAmountCents: found.amountCents },
    ];
  });
}

/** Finds the same visit twice: one customer, one day, one price. */
function repeatFinder(saved: readonly SavedJobKey[]) {
  const key = (job: SavedJobKey) => `${job.day}|${job.amountCents}`;
  const seen = groupBy(
    saved.map((job) => ({ key: key(job), row: null as number | null, visit: visitOf(job) })),
    (one) => one.key,
  );
  return (job: PastJob): Stop | null => {
    const visit = visitOf(job);
    const sameDay = seen.get(key(job)) ?? [];
    if (isNameless(visit)) {
      // As many as are saved already are those; the rest are new.
      const at = sameDay.findIndex((one) => one.row === null && isNameless(one.visit));
      if (at < 0) return null;
      sameDay.splice(at, 1);
      return { reason: "already_saved", sameAsRow: null };
    }
    const first = sameDay.find((one) => sameVisit(one.visit, visit));
    if (!first) {
      seen.set(key(job), [...sameDay, { key: key(job), row: job.row, visit }]);
      return null;
    }
    return { reason: first.row === null ? "already_saved" : "same_as_row", sameAsRow: first.row };
  };
}

const MAX_LENGTH = { customer: 80, address: 300, tech: 80, job_type: 300 } as const;
/** Rounded percents: cents may be off, a dollar may not. */
const ROUNDING_CENTS = 99;
const near = (a: number, b: number) => Math.abs(a - b) <= ROUNDING_CENTS;

type Split = Pick<PastJob, "techShareCents" | "partsCents" | "partsBy" | "keptCents">;

/** Null: the four amounts don't add up, or the costs are more than the price and nothing in the file says so. */
export function splitOf(m: {
  amount: number;
  parts: number | undefined;
  techPay: number | undefined;
  kept: number | undefined;
}): Split | null {
  const parts = m.parts ?? 0;
  const partsCents = m.parts ?? null;
  if (m.techPay === undefined) {
    if (m.kept === undefined) {
      return { techShareCents: null, partsCents, partsBy: "business", keptCents: null };
    }
    const rest = m.amount - parts - m.kept;
    if (rest < -ROUNDING_CENTS) return null;
    const techShareCents = Math.max(rest, 0);
    return {
      techShareCents,
      partsCents,
      partsBy: "business",
      keptCents: m.amount - techShareCents - parts,
    };
  }
  const afterAll = m.amount - m.techPay - parts;
  const afterPay = m.amount - m.techPay;
  if (m.kept === undefined && afterAll < 0) return null;
  if (m.kept === undefined || near(m.kept, afterAll)) {
    return {
      techShareCents: m.techPay,
      partsCents,
      partsBy: "business",
      keptCents: afterAll,
    };
  }
  // The tech bought the parts, and their pay has that money in it.
  if (near(m.kept, afterPay) && parts <= m.techPay) {
    return { techShareCents: m.techPay, partsCents, partsBy: "tech", keptCents: afterPay };
  }
  return null;
}

const dollars = (cents: number) =>
  `${cents < 0 ? "-" : ""}$${(Math.abs(cents) / 100).toFixed(cents % 100 === 0 ? 0 : 2)}`;

const TOTAL = /^(grand |sub ?|monthly |month |year |yearly )?totals?\b|^sum\b|\btotals?:?$/i;
/** Words of a total that stands beside a date: "Total", "Monthly total", "Total for March 2025". */
const TOTAL_WORDS =
  /^(grand|sub|day|daily|week|weekly|month|monthly|year|yearly|for|of|the|jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec|january|february|march|april|june|july|august|september|october|november|december|\d+)$/;
function isOnlyTotal(text: string): boolean {
  const words = text.toLowerCase().match(/[a-z]+|\d+/g) ?? [];
  const rest = words.filter((word) => !/^(sub)?totals?$|^sum$/.test(word));
  return rest.length < words.length && rest.every((word) => TOTAL_WORDS.test(word));
}
/** "Canceled", "Cancelled by client", "Job canceled - no show": short, so no long note is one. */
const CANCELED = /^(job |was |customer |client )?cancel+ed\b.{0,40}$/i;

export interface ReadRows {
  jobs: PastJob[];
  leftOut: ImportLeftOut[];
  /** Rows whose amounts don't agree, for the "What you kept" column. */
  notAddingUp: number;
  rowsWithDateAbove: number;
}

interface Stop {
  reason: ImportRowReason;
  text?: string;
  sameAsRow?: number | null;
}
const stop = (reason: ImportRowReason, text?: string): Stop => ({ reason, ...(text && { text }) });
const isStop = (one: object): one is Stop => "reason" in one;

interface Places {
  at: Partial<Record<ImportKind, number>>;
  notes: readonly { index: number; label: string }[];
  datesTurned?: boolean;
}

const turned = (cell: FileCell): FileCell => {
  const day = cell.day && swappedDay(cell.day);
  return day ? { ...cell, text: day, day } : cell;
};

const reader = (row: FileRow, { at, notes, datesTurned }: Places) => {
  const cell = (kind: ImportKind) => {
    const index = at[kind];
    const found = index === undefined ? undefined : row.cells[index];
    return found && datesTurned && kind === "date" ? turned(found) : found;
  };
  const text = (kind: ImportKind) => {
    const found = cell(kind);
    return found && !isBlank(found) ? found.text : "";
  };
  const note = notes
    .flatMap(({ index, label }) => {
      const value = row.cells[index];
      if (!value || isBlank(value)) return [];
      return [label === "" ? value.text : `${label}: ${value.text}`];
    })
    .join("\n");
  return { cell, text, note };
};
type RowReader = ReturnType<typeof reader>;

/** A total, a line like "January", or a canceled job: never a job, and nothing to fix. */
function notAJob(row: FileRow, { cell, text }: RowReader, order: ImportDateOrder): Stop | null {
  const noDay = dayOf(cell("date"), order) == null;
  if (
    noDay &&
    (SAYS_WHAT.every((kind) => text(kind) === "") || row.cells.some((one) => TOTAL.test(one.text)))
  ) {
    return stop(row.cells.some((one) => centsOf(one) != null) ? "total" : "not_a_job");
  }
  if (!noDay && row.cells.some((one) => isOnlyTotal(one.text))) return stop("total");
  return row.cells.some((one) => CANCELED.test(one.text)) ? stop("canceled") : null;
}

function readDay(
  { cell, text }: RowReader,
  order: ImportDateOrder,
  today: string,
  above: FileCell | undefined,
): Stop | string {
  const day =
    dayOf(cell("date"), order) === undefined ? dayOf(above, order) : dayOf(cell("date"), order);
  if (day === undefined) return stop("no_date");
  if (day === null) return stop("bad_date", text("date"));
  return day >= today ? stop("future_date", text("date")) : day;
}

const COSTS = ["quoted", "parts", "tech_pay", "kept"] as const;
function readMoney({
  cell,
  text,
}: RowReader): Stop | ({ amount: number; quoted: number | undefined } & Split) {
  const amount = centsOf(cell("amount"));
  if (amount === undefined) return stop("no_amount");
  if (amount === null || amount < 0) return stop("bad_amount", text("amount"));
  const bad = COSTS.find((kind) => centsOf(cell(kind)) === null);
  if (bad) return stop("bad_amount", text(bad));
  // A cost is a cost, also when the file writes it below zero.
  const cost = (kind: ImportKind) => {
    const cents = centsOf(cell(kind));
    return cents == null ? undefined : Math.abs(cents);
  };
  const [parts, techPay, kept] = [
    cost("parts"),
    cost("tech_pay"),
    centsOf(cell("kept")) ?? undefined,
  ];
  const split = splitOf({ amount, parts, techPay, kept });
  if (!split && kept === undefined) {
    const costs = [parts, techPay].flatMap((cents) => (cents ? [dollars(cents)] : []));
    return stop("does_not_add_up", `${costs.join(" + ")} is more than ${dollars(amount)}`);
  }
  if (!split) {
    const taken = [parts, techPay].flatMap((cents) => (cents ? [` − ${dollars(cents)}`] : []));
    return stop(
      "does_not_add_up",
      `${dollars(amount)}${taken.join("")} isn’t ${dollars(kept ?? 0)}`,
    );
  }
  return { amount, quoted: cost("quoted"), ...split };
}

const MAX_NOTE = 1000;
function readAbout({ cell, text, note }: RowReader): Stop | { phone: string | null } {
  if (SAYS_WHAT.every((kind) => text(kind) === "")) return stop("nothing_about_it");
  const phone = phoneOf(cell("phone"));
  if (phone === null) return stop("bad_phone", text("phone"));
  const kinds = Object.keys(MAX_LENGTH) as (keyof typeof MAX_LENGTH)[];
  const long = kinds.find((kind) => text(kind).length > MAX_LENGTH[kind]);
  if (note.length > MAX_NOTE) return stop("too_long", `${note.slice(0, 60)}...`);
  return long ? stop("too_long", `${text(long).slice(0, 60)}...`) : { phone: phone ?? null };
}

function readJob(
  row: FileRow & { sheet: string },
  read: RowReader,
  order: ImportDateOrder,
  today: string,
  dayAbove: FileCell | undefined,
): Stop | PastJob {
  const never = notAJob(row, read, order);
  if (never) return never;
  const day = readDay(read, order, today, dayAbove);
  if (typeof day !== "string") return day;
  const money = readMoney(read);
  if (isStop(money)) return money;
  const about = readAbout(read);
  if (isStop(about)) return about;
  const { amount, quoted, ...split } = money;
  return {
    sheet: row.sheet,
    row: row.row,
    day,
    amountCents: amount,
    quotedCents: quoted ?? null,
    ...split,
    phone: about.phone,
    customer: read.text("customer") || null,
    address: read.text("address") || null,
    jobType: read.text("job_type"),
    tech: read.text("tech"),
    notes: read.note || null,
  };
}

/** A row handed back stands alone: with the date it had from above, and no price copied from a merged cell. */
function cellsBack(row: FileRow, { at }: Places, above: FileCell | undefined) {
  const money = MONEY_KINDS.flatMap((kind) => at[kind] ?? []);
  const cells = row.cells.map((one, index) =>
    one.copied && money.includes(index) ? "" : one.text,
  );
  const dateAt = at.date;
  const date = dateAt === undefined ? undefined : row.cells[dateAt];
  if (dateAt === undefined || !above || (date && !isBlank(date))) return cells;
  while (cells.length < dateAt) cells.push("");
  cells[dateAt] = above.text;
  return cells;
}

const NO_JOB: readonly ImportRowReason[] = ["total", "not_a_job"];

const leftOutOf = (
  row: FileRow & { sheet: string },
  { text }: RowReader,
  out: Stop,
  places: Places,
  above: FileCell | undefined,
): ImportLeftOut => ({
  sheet: row.sheet,
  row: row.row,
  reason: out.reason,
  text: out.text ?? null,
  sameAsRow: out.sameAsRow ?? null,
  needsFix: (importFixReasons as readonly string[]).includes(out.reason),
  customer: text("customer") || text("phone") || null,
  about: [text("job_type"), text("address")].filter(Boolean).join(", ") || null,
  cells: cellsBack(row, places, NO_JOB.includes(out.reason) ? undefined : above),
});

/** The last date seen in the sheet, for files that write it once a day. */
function datesAbove() {
  let last: { sheet: string; cell: FileCell } | undefined;
  let rows = 0;
  return {
    above: (sheet: string) => (last?.sheet === sheet ? last.cell : undefined),
    passed(sheet: string, date: FileCell | undefined, noJob: boolean) {
      if (date && !isBlank(date)) last = { sheet, cell: date };
      else if (last?.sheet === sheet && !noJob) rows++;
    },
    count: () => rows,
  };
}

export function readRows(input: {
  rows: readonly (FileRow & { sheet: string })[];
  places: Places;
  dateOrder: ImportDateOrder | null;
  dateFromAbove: boolean;
  /** The business's own day now: a past job is before it. */
  today: string;
  saved: readonly SavedJobKey[];
}): ReadRows {
  const jobs: PastJob[] = [];
  const leftOut: ImportLeftOut[] = [];
  const repeatOf = repeatFinder(input.saved);
  const dates = datesAbove();
  for (const row of input.rows) {
    const read = reader(row, input.places);
    const dayAbove = input.dateFromAbove ? dates.above(row.sheet) : undefined;
    const job = readJob(row, read, input.dateOrder ?? "month_first", input.today, dayAbove);
    dates.passed(row.sheet, read.cell("date"), isStop(job) && NO_JOB.includes(job.reason));
    const out = isStop(job) ? job : repeatOf(job);
    if (out === null) {
      jobs.push(job as PastJob);
      continue;
    }
    leftOut.push(leftOutOf(row, read, out, input.places, dayAbove));
  }
  const notAddingUp = leftOut.filter((one) => one.reason === "does_not_add_up").length;
  return { jobs, leftOut, notAddingUp, rowsWithDateAbove: dates.count() };
}
