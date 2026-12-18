// The job drawer's correction (B240, Edan in issue 237): who sees it, the Money card's lines, the typed
// amount and the new split in words. The split itself comes from the API's preview; the API
// checks and saves the correction. Spec: agent-os/specs/2026-12-18-2300-web-owner-correction
import {
  type Cents,
  type CorrectionPreview,
  formatMoney,
  type JobListItem,
  MAX_CLOSE_CENTS,
} from "@jovi/shared";
import { t } from "../../i18n";
import { centsOfText } from "../ui";
import { shortDateTime } from "./jobs";

const money = (cents: number) => formatMoney(cents as Cents);

/** Only a done job has an amount to correct, and only for someone who may change it. */
export const showsCorrection = (job: JobListItem, actions: readonly string[]): boolean =>
  job.status === "done" && actions.includes("job.change_amount_after_close");

/** The typed new amount in cents, or null when blank, not money, or above a close's limit. */
export function correctionCents(text: string): number | null {
  const cents = centsOfText(text);
  return typeof cents === "number" && cents <= MAX_CLOSE_CENTS ? cents : null;
}

/** "Dani gets", or "Tech gets" when the job has no tech name. */
const techGets = (job: JobListItem) =>
  job.techName ? t("jobs.money.gets", { name: job.techName }) : t("jobs.money.techGets");

export type MoneyLine = { label: string; value: string };

/** The Money card: "Closed <time> by <tech> · <method>", then the saved money. */
export function moneyCard(
  job: JobListItem,
  preview: CorrectionPreview,
  timeZone: string,
): { closed: string | null; lines: MoneyLine[] } {
  const method = job.paymentMethod ? t(`jobs.payment.${job.paymentMethod}`) : t("jobs.none");
  const time = job.closedAt ? shortDateTime(job.closedAt, timeZone) : null;
  let closed: string | null = null;
  if (time) {
    closed = job.techName
      ? t("jobs.money.closedBy", { time, name: job.techName, method })
      : t("jobs.money.closed", { time, method });
  }
  return {
    closed,
    lines: [
      { label: t("jobs.money.paid"), value: money(preview.now.amountCents) },
      { label: t("jobs.money.parts"), value: money(preview.partsCents) },
      {
        label: t("jobs.money.share"),
        value: t("jobs.money.percent", { percent: preview.techPercent }),
      },
      { label: techGets(job), value: money(preview.now.techShareCents) },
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
  const change = (before: number, next: number) =>
    t("jobs.correct.change", { before: money(before), after: money(next) });
  return [
    { label: techGets(job), change: change(now.techShareCents, after.techShareCents) },
    {
      label: t("jobs.correct.keeps"),
      change: change(now.businessKeepsCents, after.businessKeepsCents),
    },
  ];
}

/** Save is on for a valid amount that differs from the saved one, with a reason (B259). */
export function canSaveCorrection(
  text: string,
  preview: CorrectionPreview | undefined,
  reason: string,
): boolean {
  const cents = correctionCents(text);
  return (
    preview !== undefined &&
    cents !== null &&
    cents !== preview.now.amountCents &&
    reason.trim() !== ""
  );
}

/** "Dani sees this reason." under the Reason box (B259). */
export const reasonHint = (job: JobListItem): string =>
  job.techName
    ? t("jobs.correct.reasonHint", { name: job.techName })
    : t("jobs.correct.reasonHintNoName");

/** "Adds a correction line to Dani's balance." */
export const correctionInfo = (job: JobListItem): string =>
  job.techName ? t("jobs.correct.info", { name: job.techName }) : t("jobs.correct.infoNoName");

// The job is no longer done, gone, or access changed: Try again would fail the same way.
const GONE = new Set(["illegal_status_change", "not_found", "permission_denied", "no_business"]);

/** A failed save's words. */
export const correctionErrorText = (code: string | null): string =>
  code && GONE.has(code) ? t("jobs.correct.gone") : t("jobs.correct.failed");
