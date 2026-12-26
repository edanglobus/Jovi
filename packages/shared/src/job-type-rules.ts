// What a job type's form checks, the same in both apps (B475, B582, moved down from the web): the name, the
// price range, the questions, a typed percent. It answers codes: each app has its own words. The API checks it all again.
import { JOB_TYPE_NAME_MAX, type JobType, MAX_QUOTED_PRICE_CENTS } from "./contract/jobs";
import { oneLine } from "./control-characters";
import {
  type QuestionLineCode,
  type QuestionLines,
  questionLines,
  questionsOf,
  type TypedQuestion,
} from "./job-type-questions";
import { type Cents, centsOfText, formatMoney } from "./money";

/** What a line under a field says. */
export type JobTypeLineCode =
  | "nameMissing"
  | "nameTooLong"
  | "nameTaken"
  | "priceInvalid"
  | "priceTooHigh"
  | "minAboveMax"
  | "percentWrong"
  | QuestionLineCode;
export type JobTypeLines = Partial<Record<"name" | "price" | "percent", JobTypeLineCode>> & {
  questions?: QuestionLines;
};

export type TypedJobType = {
  name: string;
  /** Dollars as typed; blank = no price. */
  min: string;
  max: string;
  /** Left out by a form that has none: they stay as they are. */
  questions?: readonly TypedQuestion[];
  isOwnShare: boolean;
  percent: string;
};

/** What the API holds: null until an added type is saved; `percent` undefined until it is read. */
export type SavedJobType = { jobType: JobType | null; percent: number | null | undefined };

/** Saved cents as the price box shows them: "$1,800", or "" for no price. */
export const priceText = (cents: number | null): string =>
  cents === null ? "" : formatMoney(cents as Cents, undefined, undefined, { trimZeroCents: true });

export function nameLine(typed: string): JobTypeLineCode | undefined {
  const name = oneLine(typed);
  if (name === "") return "nameMissing";
  // UTF-16 length, as the API counts it.
  return name.length > JOB_TYPE_NAME_MAX ? "nameTooLong" : undefined;
}

/** The line of a price range typed in dollars; blank = no price. */
export function priceLine(typed: { min: string; max: string }): JobTypeLineCode | undefined {
  const min = centsOfText(typed.min);
  const max = centsOfText(typed.max);
  if (min === undefined || max === undefined) return "priceInvalid";
  if ((min ?? 0) > MAX_QUOTED_PRICE_CENTS || (max ?? 0) > MAX_QUOTED_PRICE_CENTS) {
    return "priceTooHigh";
  }
  if (min !== null && max !== null && min > max) return "minAboveMax";
  return undefined;
}

const PERCENT_MAX = 100;

/** `40` or `40%` (spaces trimmed) is 40; blank is null; anything else undefined (not a percent). */
export function percentOfText(text: string): number | null | undefined {
  const trimmed = text.trim().replace(/\s*%$/, "");
  if (trimmed === "") return text.trim() === "" ? null : undefined;
  if (!/^\d{1,3}$/.test(trimmed)) return undefined;
  const percent = Number(trimmed);
  return percent <= PERCENT_MAX ? percent : undefined;
}

/** A saved percent as the box shows it. */
export const percentText = (percent: number | null) => (percent === null ? "" : `${percent}%`);

/** What the fields start with. */
export const typedOf = ({ jobType, percent }: SavedJobType): TypedJobType => ({
  name: jobType?.name ?? "",
  min: priceText(jobType?.priceMinCents ?? null),
  max: priceText(jobType?.priceMaxCents ?? null),
  questions: questionsOf(jobType?.fields ?? []),
  isOwnShare: typeof percent === "number",
  percent: percentText(percent ?? null),
});

/** The lines under the fields. Empty means send. */
export function linesOf(typed: TypedJobType): JobTypeLines {
  const name = nameLine(typed.name);
  const price = priceLine(typed);
  const questions = questionLines(typed.questions ?? []);
  const isPercentWrong = typed.isOwnShare && typeof percentOfText(typed.percent) !== "number";
  return {
    ...(name && { name }),
    ...(price && { price }),
    ...(Object.keys(questions).length > 0 && { questions }),
    ...(isPercentWrong && { percent: "percentWrong" as const }),
  };
}
