// The money of a close on the page of a job's link (B656): the check the tech sees, and when to ask again.
// The split is the ledger's. Spec: agent-os/specs/2026-12-25-2200-job-by-link/b656.md
import type { Cents, jobLinkCloseFormSchema, jobLinkSeenFormSchema, PartLine } from "@jovi/shared";
import type { z } from "zod";
import { type CloseMoney, type CloseView, partsAboveAmount } from "../../jobs";
import { type CloseSplit, splitClose } from "../../ledger";
import type { HeldJob } from "./ports";

/** The form as typed, and the numbers its check showed. */
export type CloseForm = z.infer<typeof jobLinkCloseFormSchema>;
export type SeenNumbers = z.infer<typeof jobLinkSeenFormSchema>;

export interface CloseCheck {
  percent: number;
  /** All the customer paid, with the tax. */
  totalCents: Cents;
  taxCents: Cents;
  /** The tech's own parts: they get these back first. */
  partsCents: Cents;
  /** What the percent is of: a tax the business keeps is not in it. */
  leftCents: Cents;
  /** The tech's percent of what is left. */
  cutCents: Cents;
  /** Their cut and their parts. */
  keepCents: Cents;
  /** Negative: the tech gives it to the business. */
  moveCents: Cents;
  /** The parts cost more than the job (B35). */
  needsConfirm: boolean;
}

/** Why Close job saved nothing: the numbers are not the ones they saw, or the parts need a yes. */
export type CloseAsk = "changed" | "parts";

/** The rate the form begins with. A 0 is no tax, as in the apps. */
export const startTax = (job: Pick<HeldJob, "startTaxBasisPoints">): number | null =>
  job.startTaxBasisPoints || null;

/** A tax the tech did not touch follows the job; a typed one stays, but only on a job that has a tax. */
export const keepsTypedTax = (
  typed: number | null | undefined,
  began: number | null,
  job: HeldJob,
): boolean => startTax(job) !== null && (typed || null) !== began;
const taxFor = (form: CloseForm, job: HeldJob) =>
  keepsTypedTax(form.tax, form.start_tax, job) ? form.tax || null : startTax(job);

const partsOf = (form: CloseForm): PartLine[] =>
  form.parts > 0
    ? [{ name: "Parts", quantity: 1, costCents: form.parts as Cents, paidBy: "tech" }]
    : [];

function splitOf(form: CloseForm, job: HeldJob, view: CloseView): CloseSplit {
  const split = splitClose(
    {
      amountCents: form.amount,
      parts: partsOf(form),
      paymentMethod: form.method,
      paidTo: form.paid_to,
      taxBasisPoints: taxFor(form, job),
    },
    view,
  );
  // The form allows only whole cents and the database whole percents 0-100, so this is our bug.
  if (!split.ok) throw new Error(`close split failed: ${split.error}`);
  return split.value;
}

/** What the check page shows, and the money a close with it saves. */
export function checkOf(
  form: CloseForm,
  job: HeldJob,
  view: CloseView,
): { check: CloseCheck; money: CloseMoney } {
  const split = splitOf(form, job, view);
  const amountCents = form.amount as Cents;
  const shared = split.techSharesTax ? split.taxCents : 0;
  return {
    check: {
      percent: split.techPercent,
      totalCents: (amountCents + split.taxCents) as Cents,
      taxCents: split.taxCents,
      partsCents: form.parts as Cents,
      leftCents: (amountCents + shared - form.parts) as Cents,
      cutCents: (split.techShareCents - form.parts) as Cents,
      keepCents: split.techShareCents,
      moveCents: split.balanceChangeCents,
      needsConfirm: partsAboveAmount(amountCents, split.parts),
    },
    money: { amountCents, paymentMethod: form.method, ...split },
  };
}

/** Looks at the numbers, not at what the owner changed: a change they can't feel stops nobody. */
export function askAgain(
  check: CloseCheck,
  seen: SeenNumbers,
  isConfirmed: boolean,
): CloseAsk | null {
  const isSame =
    check.percent === seen.seen_percent &&
    check.totalCents === seen.seen_total &&
    check.keepCents === seen.seen_keep &&
    check.moveCents === seen.seen_move;
  if (!isSame) return "changed";
  return check.needsConfirm && !isConfirmed ? "parts" : null;
}
