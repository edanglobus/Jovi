// The estimate form both apps use (B334): what a person types, checked into the request's body.
// A problem is a code, the words are each app's. No sum of money here: totals are the API's.
// Spec: agent-os/specs/2026-12-22-2307-estimate-screens
import {
  customerNote,
  type Estimate,
  type EstimateLineInput,
  estimateLimits,
  estimateLineInputSchema,
} from "./contract/estimates";
import type { JobStatus } from "./contract/jobs";
import { type Cents, centsOfText, formatMoney } from "./money";

export type EstimateFormLine = { text: string; quantity: string; price: string };
/** Everything as typed. */
export type EstimateForm = {
  lines: EstimateFormLine[];
  taxPercent: string;
  validDays: string;
  note: string;
};

export type EstimateFormField =
  | `lines.${number}.${keyof EstimateFormLine}`
  | "taxPercent"
  | "validDays"
  | "note";
export type EstimateFormProblem = "missing" | "invalid" | "too_long" | "too_high";
export type EstimateFormProblems = Partial<Record<EstimateFormField, EstimateFormProblem>>;

/** What createEstimate and editEstimate take, without the business. */
export type EstimateFormBody = {
  lines: EstimateLineInput[];
  taxBasisPoints: number;
  validDays: number;
  note: string;
};
export type EstimateFormCheck =
  | { ok: true; body: EstimateFormBody }
  | { ok: false; problems: EstimateFormProblems };

export const EMPTY_ESTIMATE_LINE: EstimateFormLine = { text: "", quantity: "", price: "" };

/** "8.25" or "8.25%" -> 825; blank -> 0; not a rate from 0 to 100 -> undefined. By its digits. */
export function basisPointsOfText(text: string): number | undefined {
  const compact = text.trim().replace(/\s*%$/, "");
  if (compact === "") return 0;
  const [, whole, part = ""] = /^(\d+)(?:\.(\d{1,2}))?$/.exec(compact) ?? [];
  if (whole === undefined) return undefined;
  const points = Number(whole) * 100 + Number(part.padEnd(2, "0"));
  return points <= estimateLimits.maxTaxBasisPoints ? points : undefined;
}

/** 825 -> "8.25%", 800 -> "8%". */
export function taxPercentText(basisPoints: number): string {
  const part = String(basisPoints % 100)
    .padStart(2, "0")
    .replace(/0+$/, "");
  return `${Math.floor(basisPoints / 100)}${part && `.${part}`}%`;
}

/** The estimate as text to edit; null is a new one. There is always a line to type in. */
export function estimateForm(estimate: Estimate | null): EstimateForm {
  const lines = (estimate?.lines ?? []).map((line) => ({
    text: line.text,
    quantity: String(line.quantity),
    price: formatMoney(line.unitCents as Cents),
  }));
  return {
    lines: lines.length > 0 ? lines : [EMPTY_ESTIMATE_LINE],
    taxPercent: estimate ? taxPercentText(estimate.taxBasisPoints) : "",
    validDays: String(estimate?.validDays ?? estimateLimits.defaultValidDays),
    note: estimate?.note ?? "",
  };
}

/** True once anything typed differs from the saved estimate (null: from an empty form). */
export const estimateFormChanged = (form: EstimateForm, estimate: Estimate | null): boolean =>
  JSON.stringify(inOrder(form)) !== JSON.stringify(inOrder(estimateForm(estimate)));

const inOrder = ({ lines, taxPercent, validDays, note }: EstimateForm) => [
  lines.map(({ text, quantity, price }) => [text, quantity, price]),
  taxPercent,
  validDays,
  note,
];

/** A line with every field blank is not an item: it is dropped on save. */
export const isBlankEstimateLine = (line: EstimateFormLine): boolean =>
  `${line.text}${line.quantity}${line.price}`.trim() === "";

const wholeNumber = (text: string, min: number, max: number): number | undefined => {
  const value = /^\d+$/.test(text.trim()) ? Number(text) : undefined;
  return value !== undefined && value >= min && value <= max ? value : undefined;
};

type Read<Value> = { value: Value } | { problem: EstimateFormProblem };

function readText(text: string): Read<string> {
  const value = text.trim();
  if (value === "") return { problem: "missing" };
  if (value.length > estimateLimits.lineTextMaxChars) return { problem: "too_long" };
  const isPlain = estimateLineInputSchema.shape.text.safeParse(value).success;
  return isPlain ? { value } : { problem: "invalid" };
}

function readNumber(text: string, min: number, max: number): Read<number> {
  if (text.trim() === "") return { problem: "missing" };
  const value = wholeNumber(text, min, max);
  return value === undefined ? { problem: "invalid" } : { value };
}

function readPrice(text: string): Read<number> {
  const cents = centsOfText(text);
  if (cents === null) return { problem: "missing" };
  if (cents === undefined) return { problem: "invalid" };
  return cents > estimateLimits.maxCents ? { problem: "too_high" } : { value: cents };
}

function readTax(text: string): Read<number> {
  const value = basisPointsOfText(text);
  return value === undefined ? { problem: "invalid" } : { value };
}

function readNote(text: string): Read<string> {
  const value = text.trim();
  if (value.length > estimateLimits.noteMaxChars) return { problem: "too_long" };
  return customerNote.safeParse(value).success ? { value } : { problem: "invalid" };
}

/** The body to send, or what is wrong by field, in the order the fields show. */
export function checkEstimateForm(form: EstimateForm): EstimateFormCheck {
  const problems: EstimateFormProblems = {};
  // A refused value never leaves this function: the answer is then the problems.
  const take = <Value>(field: EstimateFormField, read: Read<Value>, none: Value): Value => {
    if ("value" in read) return read.value;
    problems[field] = read.problem;
    return none;
  };
  const lines: EstimateLineInput[] = [];
  form.lines.forEach((line, at) => {
    if (isBlankEstimateLine(line)) return;
    lines.push({
      text: take(`lines.${at}.text`, readText(line.text), ""),
      quantity: take(
        `lines.${at}.quantity`,
        readNumber(line.quantity, 1, estimateLimits.maxQuantity),
        0,
      ),
      unitCents: take(`lines.${at}.price`, readPrice(line.price), 0),
    });
  });
  const taxBasisPoints = take("taxPercent", readTax(form.taxPercent), 0);
  const { minValidDays, maxValidDays } = estimateLimits;
  const validDays = take("validDays", readNumber(form.validDays, minValidDays, maxValidDays), 0);
  const note = take("note", readNote(form.note), "");
  if (Object.keys(problems).length > 0) return { ok: false, problems };
  return { ok: true, body: { lines, taxBasisPoints, validDays, note } };
}

/** A done or canceled job's estimate is only read. */
export const isJobOpen = (status: JobStatus): boolean => status !== "done" && status !== "canceled";

export type EstimateAction = "edit" | "send" | "resend" | "revise" | "decide";

/** What a person may do with the job's estimate now (null: none yet). Display only: the API decides. */
export function estimateActions(
  estimate: Pick<Estimate, "status" | "emailFailedAt" | "emailChanged"> | null,
  { jobOpen, canDecide }: { jobOpen: boolean; canDecide: boolean },
): EstimateAction[] {
  if (!jobOpen) return [];
  const decide: EstimateAction[] = canDecide ? ["decide"] : [];
  switch (estimate?.status) {
    case undefined:
      return ["edit"];
    case "draft":
      return ["edit", "send", ...decide];
    case "sent": {
      const isMarked = estimate.emailFailedAt !== null || estimate.emailChanged;
      return [...(isMarked ? (["resend"] as const) : []), "revise", ...decide];
    }
    case "expired":
      return ["revise", ...decide];
    case "declined":
      return ["revise"];
    default:
      return [];
  }
}
