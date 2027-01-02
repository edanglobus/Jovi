// The rules for closing a job as done that both apps use (F4, moved down from the phone for B321):
// parts, method, who has the money, the body and its key, the split preview, and what an answer
// means. The API splits the money: nothing here works out a share.
// Spec: agent-os/specs/2026-12-23-0016-web-close-job
import { MAX_CLOSE_CENTS } from "./constants/limits";
import type { ApiResult } from "./contract/client";
import {
  type CustomerLines,
  type closeJob,
  defaultPaidTo,
  type JobClose,
  type JobStatus,
  type MoneyParty,
  type PaymentMethod,
} from "./contract/jobs";
import type { ClosePreview, previewJobClose } from "./contract/ledger";
import { cleanLines, oneLine } from "./control-characters";

/** The contract's part line limit and count range. */
const MAX_PARTS = 50;
const MAX_COUNT = 999;

/** A part as it is typed: what one cost, and how many. */
export interface PartDraft {
  name: string;
  eachCents: number;
  /** What the customer pays for one (B1008); left out: inside the job's price, and not on the receipt. */
  customerEachCents?: number | undefined;
  count: number;
  paidBy: MoneyParty;
}

export interface MethodPick {
  paymentMethod: PaymentMethod | null;
  paidTo: MoneyParty;
  /** Who has the money was picked by hand: a new method no longer changes it. */
  paidToByHand: boolean;
}

export const pickMethod = <F extends MethodPick>(form: F, method: PaymentMethod): F => ({
  ...form,
  paymentMethod: method,
  paidTo: form.paidToByHand ? form.paidTo : defaultPaidTo(method),
});

export const pickPaidTo = <F extends MethodPick>(form: F, paidTo: MoneyParty): F => ({
  ...form,
  paidTo,
  paidToByHand: true,
});

const lineCents = (part: PartDraft): number => part.eachCents * part.count;

const customerLineCents = (part: PartDraft): number => (part.customerEachCents ?? 0) * part.count;

/** The contract caps one line at the close limit: a bigger line is refused here. */
const lineFits = (part: PartDraft): boolean =>
  lineCents(part) <= MAX_CLOSE_CENTS && customerLineCents(part) <= MAX_CLOSE_CENTS;

export function addPart(parts: PartDraft[], part: PartDraft): PartDraft[] {
  if (parts.length >= MAX_PARTS || oneLine(part.name) === "" || part.eachCents <= 0) return parts;
  return lineFits(part) ? [...parts, part] : parts;
}

export const removePart = (parts: PartDraft[], index: number): PartDraft[] =>
  parts.filter((_, i) => i !== index);

export const changeCount = (parts: PartDraft[], index: number, by: number): PartDraft[] =>
  parts.map((part, i) => {
    if (i !== index) return part;
    const next = { ...part, count: Math.min(MAX_COUNT, Math.max(1, part.count + by)) };
    return lineFits(next) ? next : part;
  });

export function partsTotals(parts: PartDraft[]) {
  const paidBy = (who: MoneyParty) =>
    parts.filter((part) => part.paidBy === who).reduce((sum, part) => sum + lineCents(part), 0);
  const techPaidCents = paidBy("tech");
  const businessPaidCents = paidBy("business");
  return {
    lines: parts.length,
    customerCents: parts.reduce((sum, part) => sum + customerLineCents(part), 0),
    totalCents: techPaidCents + businessPaidCents,
    techPaidCents,
    businessPaidCents,
  };
}

/** What stands beside the job's own price for the customer (B1008). */
export interface CustomerExtras {
  serviceFeeCents: number;
  parts: PartDraft[];
}

/**
 * Everything the customer pays before tax, the `amountCents` of a close: the job's own price, the fee and
 * the parts that have a price of their own. Null: no price yet, also with a fee, so it never goes without it.
 */
export function chargedCents(jobCents: number | null, extras: CustomerExtras): number | null {
  const beside = extras.serviceFeeCents + partsTotals(extras.parts).customerCents;
  return jobCents === null ? null : jobCents + beside;
}

/** Not paid goes with no price, but not with only a fee or a part's price: the price asked at Mark paid would be
 * the fee alone. */
export const needsOwnPrice = (
  form: { amount: string; notPaid?: boolean },
  { serviceFeeCents, parts }: CustomerExtras,
): boolean =>
  form.notPaid === true &&
  form.amount.trim() === "" &&
  serviceFeeCents + partsTotals(parts).customerCents > 0;

/** What the receipt will say, line by line, before it is sent; null: one line, as before the fee. */
export function customerLinesOf(
  jobCents: number | null,
  { serviceFeeCents, parts }: CustomerExtras,
): CustomerLines | null {
  const priced = parts.filter((part) => part.customerEachCents);
  if (serviceFeeCents === 0 && priced.length === 0) return null;
  return {
    jobCents: jobCents ?? 0,
    serviceFeeCents,
    parts: priced.map((part) => ({
      name: part.name,
      quantity: part.count,
      customerCents: customerLineCents(part),
    })),
  };
}

/** The customer's lines as rows, the same on the phone and the web; the receipt says them the same way. */
export const customerLineRows = (
  { jobCents, serviceFeeCents, parts }: CustomerLines,
  words: { job: string; fee: string },
): { key: string; label: string; cents: number }[] => [
  { key: "job", label: words.job, cents: jobCents },
  ...(serviceFeeCents > 0 ? [{ key: "fee", label: words.fee, cents: serviceFeeCents }] : []),
  ...parts.map(({ name, quantity, customerCents }, at) => ({
    key: `part ${at}`,
    label: quantity > 1 ? `${name} x${quantity}` : name,
    cents: customerCents,
  })),
];

/** F4: "Are you sure? The parts cost more than the job." The API checks it again.
 * With no price yet it is asked at Mark paid. */
export const needsPartsConfirm = (amountCents: number | null, parts: PartDraft[]): boolean =>
  amountCents !== null && partsTotals(parts).totalCents > amountCents;

type CloseSoFar = { amount: string; paymentMethod: PaymentMethod | null; notPaid?: boolean };
type MissingForClose = "price" | "how" | "priceAndHow" | null;

/** What is still to fill in before a done close can go; `other`: Other is picked, not yet which one, in the
 * form of the look before (gone with B920). Not paid needs nothing, not even a price (B933). */
export function missingForClose(form: CloseSoFar): MissingForClose;
export function missingForClose(form: CloseSoFar & { other: boolean }): MissingForClose | "which";
export function missingForClose(form: CloseSoFar & { other?: boolean }): MissingForClose | "which" {
  if (form.notPaid) return null;
  const noPrice = form.amount.trim() === "";
  if (form.paymentMethod !== null) return noPrice ? "price" : null;
  if (noPrice) return "priceAndHow";
  return form.other ? "which" : "how";
}

export type CloseBody = (typeof closeJob)["body"]["_input"];
export type PreviewBody = (typeof previewJobClose)["body"]["_input"];

/** A filled close form. The amount is cents: each app reads its own typed text. */
export interface DoneClose {
  businessId: string;
  /** All of it before tax: `chargedCents`. */
  amountCents: number;
  /** The part of the amount that is the service fee (B1008). */
  serviceFeeCents?: number;
  parts: PartDraft[];
  paymentMethod: PaymentMethod;
  paidTo: MoneyParty;
  /** Tax on top (B718), null: none. Left out by a form with no Tax field: its amount is all that was paid. */
  taxBasisPoints?: number | null;
  /** The tech the form was opened for (B535): the API refuses the close when it is another one's. */
  techId?: string;
  /** For whoever goes there next, as typed (B866). */
  nextTimeNote?: string;
}

/** Closed now, and the customer pays later (B933): there is no way they paid, and maybe no price yet. */
export interface NotPaidClose extends Omit<DoneClose, "amountCents" | "paymentMethod" | "paidTo"> {
  amountCents: number | null;
  paymentMethod: null;
}

export type ClosePlan = DoneClose | NotPaidClose;

type Extras = Pick<DoneClose, "taxBasisPoints" | "techId" | "nextTimeNote" | "serviceFeeCents">;

/** Left out when there is none, so an older body and its key stay the same. */
const seenTech = ({ techId }: Extras) => (techId === undefined ? {} : { techId });

/** Left out when there is none, like the next ones: the same body and key as before. */
const typedFee = ({ serviceFeeCents }: Extras) => (serviceFeeCents ? { serviceFeeCents } : {});

const typedTax = ({ taxBasisPoints }: Extras) =>
  taxBasisPoints === undefined ? {} : { taxBasisPoints };

/** Left out when blank, so a close without one has the same body and key as before. */
const typedNote = ({ nextTimeNote }: Extras) => {
  const text = cleanLines(nextTimeNote ?? "");
  return text === "" ? {} : { nextTimeNote: text };
};

const partLines = (parts: PartDraft[]) =>
  parts.map((part) => ({
    name: oneLine(part.name),
    quantity: part.count,
    costCents: lineCents(part),
    paidBy: part.paidBy,
    ...(part.customerEachCents ? { customerCents: customerLineCents(part) } : {}),
  }));

/** The body to ask the split with. */
export const donePreviewBody = (close: DoneClose): PreviewBody => ({
  businessId: close.businessId,
  amountCents: close.amountCents,
  parts: partLines(close.parts),
  paymentMethod: close.paymentMethod,
  paidTo: close.paidTo,
  ...typedTax(close),
  ...seenTech(close),
});

/** The body to close a job as done with. */
export const doneCloseBody = (close: DoneClose, confirmPartsAboveAmount: boolean) => ({
  businessId: close.businessId,
  result: "done" as const,
  amountCents: close.amountCents,
  parts: partLines(close.parts),
  paymentMethod: close.paymentMethod,
  paidTo: close.paidTo,
  confirmPartsAboveAmount,
  ...typedFee(close),
  ...typedTax(close),
  ...seenTech(close),
  ...typedNote(close),
});

/** The body for either way to close. */
export const closeBody = (close: ClosePlan, confirmPartsAboveAmount: boolean): CloseBody =>
  close.paymentMethod !== null
    ? doneCloseBody(close, confirmPartsAboveAmount)
    : {
        businessId: close.businessId,
        result: "not_paid",
        ...(close.amountCents !== null && { amountCents: close.amountCents }),
        parts: partLines(close.parts),
        confirmPartsAboveAmount,
        ...typedFee(close),
        ...typedTax(close),
        ...seenTech(close),
        ...typedNote(close),
      };

export interface SentClose {
  key: string;
  body: CloseBody;
}

/** Same body, same Idempotency-Key: a retry after a lost answer closes once. */
export function closeKey(prev: SentClose | null, body: CloseBody, newId: () => string): SentClose {
  const same = prev !== null && JSON.stringify(prev.body) === JSON.stringify(body);
  return { key: same ? prev.key : newId(), body };
}

export type CloseOutcome =
  | { kind: "closed"; close: JobClose }
  /** 409 parts_above_amount_not_confirmed: ask the F4 question, then send with the flag. */
  | { kind: "confirm_parts" }
  /** The job moved on or is no longer theirs. What they typed stays. */
  | { kind: "changed" }
  | { kind: "offline" }
  | { kind: "failed"; error: { code: string; message: string } };

export function closeOutcome(result: ApiResult<{ close: JobClose }>): CloseOutcome {
  if (result.ok) return { kind: "closed", close: result.value.close };
  const { code, message } = result.error;
  switch (code) {
    case "parts_above_amount_not_confirmed":
      return { kind: "confirm_parts" };
    case "illegal_status_change":
    case "job_tech_changed":
    case "not_found":
      return { kind: "changed" };
    case "service_unavailable":
      return { kind: "offline" };
    default:
      return { kind: "failed", error: { code, message } };
  }
}

/** Ask again this long after the last change of amount, method, paid to or parts. */
export const CLOSE_PREVIEW_DEBOUNCE_MS = 300;

export type PreviewView =
  | { kind: "waiting" }
  | { kind: "loading" }
  | { kind: "ready"; preview: ClosePreview }
  | { kind: "failed" }
  | { kind: "offline" }
  /** 404 or 409: the job moved on or is no longer theirs. */
  | { kind: "changed" };

export interface PreviewState {
  /** The ticket of the newest ask; any other answer is old and dropped. */
  current: number | null;
  last: number;
  view: PreviewView;
}

export const startPreview = (): PreviewState => ({
  current: null,
  last: 0,
  view: { kind: "waiting" },
});

/** A new ask for this body, or none (and old answers dropped) when the body is not ready. */
export function askPreview(
  state: PreviewState,
  body: PreviewBody | null,
): { state: PreviewState; ticket: number | null } {
  if (!body) return { state: { ...state, current: null, view: { kind: "waiting" } }, ticket: null };
  const ticket = state.last + 1;
  return { state: { current: ticket, last: ticket, view: { kind: "loading" } }, ticket };
}

export function previewAnswered(
  state: PreviewState,
  ticket: number,
  result: ApiResult<{ preview: ClosePreview }>,
): PreviewState {
  if (ticket !== state.current) return state;
  return { ...state, view: viewOf(result) };
}

function viewOf(result: ApiResult<{ preview: ClosePreview }>): PreviewView {
  if (result.ok) return { kind: "ready", preview: result.value.preview };
  switch (result.error.code) {
    case "not_found":
    case "illegal_status_change":
    case "job_tech_changed":
      return { kind: "changed" };
    case "service_unavailable":
      return { kind: "offline" };
    default:
      return { kind: "failed" };
  }
}

/** For display only, the API checks each call: `job.close` and `job.view_all`. */
export interface CloseRights {
  canClose: boolean;
  canSeeAll: boolean;
}

/** The one place that says from which status a job closes: before Arrived only for who sees all
 * jobs (B521), as `jobs.can_close_done` says in the database. */
export const closeShown = (status: JobStatus, { canClose, canSeeAll }: CloseRights): boolean =>
  canClose &&
  (status === "arrived" || (canSeeAll && (status === "accepted" || status === "on_the_way")));

/** An owner did the job: all goes to the business and no balance moves (B641). Words only, the API decides. */
export const hasNoSplit = (money: {
  techPercent: number;
  techShareCents: number;
  balanceChangeCents: number;
}): boolean =>
  money.techPercent === 0 && money.techShareCents === 0 && money.balanceChangeCents === 0;
