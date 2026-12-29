// The job drawer's correction (B240, Edan in issue 237): who sees it, the Money card's lines, the typed
// amount and the new split in words. The split itself comes from the API's preview; the API
// checks and saves the correction. Spec: agent-os/specs/2026-12-18-2300-web-owner-correction
import {
  type Cents,
  type CorrectionPreview,
  cleanLines,
  formatMoney,
  hasNoSplit,
  type JobListItem,
  taxOf,
  taxRateOfText,
  toldAndClosed,
} from "@jovi/shared";
import { t } from "../../i18n";
import { changeText, correctionCents, correctionErrorText, priceAndTax, withTax } from "../ui";
import { mayHaveSaved } from "./close";
import { jobTechName, shortDateTime, techFirstName, totalText } from "./jobs";
import { needsPartsConfirm } from "./parts-confirm";

// Moved down to features/ui (B241); kept here so the job drawer's imports stay.
export { correctionCents, correctionErrorText } from "../ui";

const money = (cents: number) => formatMoney(cents as Cents);

/** Only a paid job has an amount to correct, and only for someone who may change it. */
export const showsCorrection = (job: JobListItem, actions: readonly string[]): boolean =>
  job.status === "done" && !job.notPaid && actions.includes("job.change_amount_after_close");

/** "Dani gets", or "Tech gets" when the job has no tech name. */
const techGets = (job: JobListItem) => {
  const name = jobTechName(job);
  return name ? t("jobs.money.gets", { name }) : t("jobs.money.techGets");
};

/** kind names the row, so the drawer finds the Tech share row without matching its label. */
export type MoneyLine = {
  kind: "price" | "tax" | "paid" | "parts" | "share" | "techGets";
  label: string;
  value: string;
};

/** The Money card: "Closed <time> by <tech> · <method>", then the saved money. */
export function moneyCard(
  job: JobListItem,
  preview: CorrectionPreview,
  timeZone: string,
): { closed: string | null; lines: MoneyLine[] } {
  const method = job.paymentMethod ? t(`jobs.payment.${job.paymentMethod}`) : t("jobs.none");
  const time = job.closedAt ? shortDateTime(job.closedAt, timeZone) : null;
  let closed: string | null = null;
  const name = jobTechName(job);
  if (time) {
    closed = name
      ? t("jobs.money.closedBy", { time, name, method })
      : t("jobs.money.closed", { time, method });
  }
  return {
    closed,
    lines: [
      ...priceAndTax(preview.now).map(({ key, ...line }) => ({ kind: key, ...line })),
      {
        kind: "paid",
        label: t("jobs.money.paid"),
        value: money(withTax(preview.now.amountCents, preview.now)),
      },
      { kind: "parts", label: t("jobs.money.parts"), value: money(preview.partsCents) },
      {
        kind: "share",
        label: t("jobs.money.share"),
        value: t("jobs.money.percent", { percent: preview.techPercent }),
      },
      { kind: "techGets", label: techGets(job), value: money(preview.now.techShareCents) },
    ],
  };
}

/** What the customer paid for a done job, with its price and tax lines when there is a tax. */
export function paidWithTax(
  job: JobListItem,
  taxBasisPoints: number | null = null,
  toldCents: number | null = null,
) {
  if (job.status !== "done" || job.amountCents === null) {
    return { amount: totalText(job), told: null, lines: [] };
  }
  const { amountCents } = job;
  const now = {
    amountCents,
    taxBasisPoints,
    taxCents: taxOf(amountCents as Cents, taxBasisPoints),
  };
  return {
    amount: money(withTax(amountCents, now)),
    told: toldLine(toldCents, now),
    lines: [...priceAndTax(now)],
  };
}

/** "Told $150, closed at $220" (B795): only when a price was told and the job closed at another one. */
export function toldLine(
  toldCents: number | null,
  closed: { amountCents: number | null; taxCents?: number | null | undefined },
): string | null {
  const prices = toldAndClosed(toldCents, closed.amountCents);
  return prices && t(closed.taxCents ? "jobs.money.toldBeforeTax" : "jobs.money.told", prices);
}

export interface DoneMoney {
  /** "Cash, Dani has it" */
  who: string;
  amount: string;
  told: string | null;
  lines: { key: string; label: string; value: string; look?: "positive" }[];
}

/** The Money part of a done job (B374): every number as the API sent it, no sums here. */
export function doneMoney(
  job: JobListItem,
  preview: CorrectionPreview,
  toldCents: number | null = null,
): DoneMoney {
  const { now, partsCents, paidTo, techPercent } = preview;
  const name = techFirstName(job) ?? t("jobs.money.theTech");
  const method = job.paymentMethod ? t(`jobs.payment.${job.paymentMethod}`) : t("jobs.none");
  const techHasIt = paidTo === "tech";
  const yours = withTax(techHasIt ? now.businessShareCents : now.businessKeepsCents, now);
  // An owner did the job (B641): nothing goes between them and the business.
  const isNoSplit =
    !techHasIt &&
    hasNoSplit({ techPercent, techShareCents: now.techShareCents, balanceChangeCents: 0 });
  const techLine = techHasIt ? "jobs.money.keeps" : "jobs.money.youGive";
  return {
    who: t(techHasIt ? "jobs.money.techHasIt" : "jobs.money.youHaveIt", { method, name }),
    amount: money(withTax(now.amountCents, now)),
    told: toldLine(toldCents, now),
    lines: [
      ...priceAndTax(now),
      ...(partsCents === 0
        ? []
        : [{ key: "parts", label: t("jobs.money.parts"), value: money(partsCents) }]),
      ...(isNoSplit
        ? []
        : [
            {
              key: "share",
              label: t("jobs.money.share"),
              value: t("jobs.money.percent", { percent: techPercent }),
            },
            { key: "tech", label: t(techLine, { name }), value: money(now.techShareCents) },
          ]),
      {
        key: "you",
        label: techHasIt ? t("jobs.money.givesYou", { name }) : t("jobs.money.youKeep"),
        value: money(yours),
        // Green is money that comes to you: a loss stays dark.
        ...(yours >= 0 && { look: "positive" as const }),
      },
    ],
  };
}

/** The new split, "before → after" for the tech and the business; none before an answer. */
export function changeLines(
  job: JobListItem,
  preview: CorrectionPreview,
): { label: string; change: string }[] {
  const { now, after } = preview;
  if (!after) return [];
  return [
    { label: techGets(job), change: changeText(now.techShareCents, after.techShareCents) },
    {
      label: t("jobs.correct.keeps"),
      change: changeText(
        withTax(now.businessKeepsCents, now),
        withTax(after.businessKeepsCents, after),
      ),
    },
  ];
}

/** The picked percent when it differs from the saved one, else null (nothing to send, B260). */
export const changedPercent = (
  percent: number | null,
  preview: CorrectionPreview | undefined,
): number | null =>
  percent === null || preview === undefined || percent === preview.techPercent ? null : percent;

/** The typed rate when it differs from the saved one; null: nothing to send, undefined: not a rate. */
export function changedRate(
  tax: string | null,
  preview: CorrectionPreview | undefined,
): number | null | undefined {
  const typed = tax === null ? null : taxRateOfText(tax);
  if (typed === undefined) return undefined;
  if (tax === null || preview === undefined) return null;
  const rate = typed ?? 0;
  return rate === (preview.now.taxBasisPoints ?? 0) ? null : rate;
}

/**
 * The amount and percent Save sends, or null when Save is off: a reason (B259), and a valid new
 * amount, a changed percent (B260) or tax rate (B719). An empty amount box sends the saved amount.
 */
export function correctionToSave(
  text: string,
  percent: number | null,
  preview: CorrectionPreview | undefined,
  reason: string,
  tax: string | null = null,
): { cents: number; techPercent: number | null; taxBasisPoints: number | null } | null {
  if (preview === undefined || cleanLines(reason) === "") return null;
  const blank = text.trim() === "";
  const cents = blank ? preview.now.amountCents : correctionCents(text);
  if (cents === null) return null;
  const techPercent = changedPercent(percent, preview);
  const taxBasisPoints = changedRate(tax, preview);
  if (taxBasisPoints === undefined) return null;
  const isSame = cents === preview.now.amountCents && techPercent === null;
  return isSame && taxBasisPoints === null ? null : { cents, techPercent, taxBasisPoints };
}

/** What Save still waits for; a wrong value says so under its own field. */
export function missingForCorrection(
  text: string,
  percent: number | null,
  preview: CorrectionPreview | undefined,
  reason: string,
  tax: string | null = null,
): "change" | "reason" | null {
  if (preview === undefined) return null;
  const isWrong = text.trim() !== "" && correctionCents(text) === null;
  if (isWrong || changedRate(tax, preview) === undefined) return null;
  // With some reason: does what is typed change anything?
  if (correctionToSave(text, percent, preview, "-", tax) === null) return "change";
  return cleanLines(reason) === "" ? "reason" : null;
}

/** Save is on for a valid amount or percent that differs from the saved one, with a reason. */
export const canSaveCorrection = (
  text: string,
  preview: CorrectionPreview | undefined,
  reason: string,
  percent: number | null = null,
): boolean => correctionToSave(text, percent, preview, reason) !== null;

/** A correction that failed after its form went: names the job and why (B469). */
export function lateCorrection(
  job: string,
  code: string | null,
): { title: string; reason: string } {
  const title = t("jobs.correct.lateFailed", { job });
  if (mayHaveSaved(code)) return { title, reason: t("jobs.correct.lateMaybe") };
  if (needsPartsConfirm(code)) return { title, reason: t("jobs.correct.partsBody") };
  return { title, reason: correctionErrorText(code) };
}

/** After a lost answer: the money read again is what was sent, so it saved. */
export const didSave = (
  sent: { cents: number; techPercent: number | null; taxBasisPoints?: number | null },
  preview: CorrectionPreview | undefined,
): boolean =>
  preview?.now.amountCents === sent.cents &&
  ((sent.taxBasisPoints ?? null) === null ||
    sent.taxBasisPoints === (preview.now.taxBasisPoints ?? 0)) &&
  (sent.techPercent === null || sent.techPercent === preview.techPercent);

/** "Dani sees this reason." under the Reason box (B259). */
export const reasonHint = (job: JobListItem): string =>
  job.techName
    ? t("jobs.correct.reasonHint", { name: job.techName })
    : t("jobs.correct.reasonHintNoName");

/** "Adds a correction line to Dani's balance." */
export const correctionInfo = (job: JobListItem): string =>
  job.techName ? t("jobs.correct.info", { name: job.techName }) : t("jobs.correct.infoNoName");
