// What the estimate page and card say (B485), without React.
import {
  countingEstimate,
  type Estimate,
  type EstimateFormProblem,
  type EstimateStatus,
  emailMark,
  estimateLimits,
  estimateNumberText,
  type HeldEstimate,
  isJobOpen,
  type JobStatus,
  markedEstimate,
} from "@jovi/shared";
import type { BadgeProps, ListRowProps } from "@jovi/ui";
import { t } from "../../i18n";
import { centsText, dayText, emailWaitsText } from "../priced";
import type { EstimateCheck, EstimatePageView } from "./estimate-flow";
import type { EstimateJob } from "./estimate-read";

export const STATUS_TONES: Record<EstimateStatus, BadgeProps["tone"]> = {
  draft: "neutral",
  sent: "info",
  approved: "success",
  declined: "error",
  expired: "warning",
  replaced: "neutral",
};

const joined = (parts: (string | null | undefined)[]) => parts.filter(Boolean).join(" · ");

/** Who it is for, then what and where. The email only when the page was given one. */
export const headLine = (job: EstimateJob, email: string | null | undefined): string =>
  [joined([job.customerName, email]), joined([job.typeName, job.address])]
    .filter(Boolean)
    .join("\n");

/** What is wrong with "Valid for". */
export const validDaysProblem = (problem: EstimateFormProblem | undefined): string | undefined => {
  const { minValidDays: min, maxValidDays: max } = estimateLimits;
  return problem && t("estimates.problem.validDays", { min, max });
};

/** A frozen estimate's days, and how it was decided. */
export function detailRows(estimate: Estimate, timeZone: string) {
  const { status, sentAt, validUntil, decidedAt, decidedHow } = estimate;
  const isDecided = status === "approved" || status === "declined";
  const rows: { title: string; value?: string; line?: string }[] = [];
  if (sentAt) rows.push({ title: t("estimates.status.sent"), value: dayText(sentAt, timeZone) });
  if (validUntil) {
    rows.push({ title: t("estimates.validUntil"), value: dayText(validUntil, timeZone) });
  }
  if (isDecided && decidedAt) {
    const day = dayText(decidedAt, timeZone);
    const how = decidedHow && t(`estimates.how.${decidedHow}`);
    // Under the word: the day and the way don't fit beside it.
    const line = how ? t("estimates.decided", { day, how }) : day;
    rows.push({ title: t(`estimates.status.${status}`), line });
  }
  return rows;
}

/** What a check asks, with the total it is about. */
export function checkWords({ kind, estimate }: EstimateCheck) {
  const names = {
    number: estimateNumberText(estimate),
    total: centsText(estimate.totalCents),
  };
  return { title: t(`estimates.${kind}Check`, names), body: t(`estimates.${kind}CheckBody`) };
}

const EMAIL_LINES = {
  failed: "priced.emailFailed",
  waiting: "priced.emailWaits",
  changed: "estimates.emailChanged",
} as const;

/** What is wrong with the last email (B532), or that it waits (B525), over the page. Over a draft it names the version before it. */
export function emailProblem({ marked, shown }: EstimatePageView, timeZone: string) {
  const mark = emailMark(marked);
  if (!marked || !mark) return null;
  const { version, emailWaitsUntil } = marked;
  const line = t(EMAIL_LINES[mark]);
  const waits = mark === "waiting" && emailWaitsUntil && emailWaitsText(emailWaitsUntil, timeZone);
  return {
    isFailed: mark === "failed",
    line: marked.id === shown?.id ? line : t("priced.ofVersion", { version, line }),
    body: waits || (mark === "changed" ? t("estimates.emailChangedBody") : null),
  };
}

type CardRow = Pick<ListRowProps, "title" | "line" | "tone" | "value" | "amount" | "icon">;

/** The one row of the card on a job; null: no card. */
export function cardRow(held: HeldEstimate, status: JobStatus): CardRow | null {
  const estimate = countingEstimate(held);
  if (!estimate) {
    return isJobOpen(status) ? { title: t("estimates.create"), icon: "plus" } : null;
  }
  const mark = emailMark(markedEstimate(held));
  return {
    title: estimateNumberText(estimate),
    value: t(`estimates.status.${estimate.status}`),
    amount: centsText(estimate.totalCents),
    ...(mark === "failed" && { line: t("priced.emailFailed"), tone: "error" }),
    ...(mark === "waiting" && { line: t("priced.emailWaits"), tone: "warning" }),
    ...(mark === "changed" && { line: t("estimates.emailChangedShort"), tone: "warning" }),
  };
}
