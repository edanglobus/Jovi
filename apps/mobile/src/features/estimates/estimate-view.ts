// What the estimate page and card say (B485), without React.
import {
  basisPointsOfText,
  type Cents,
  centsOfText,
  countingEstimate,
  DEFAULT_LOCALE,
  type Estimate,
  type EstimateFormField,
  type EstimateFormProblem,
  type EstimateStatus,
  emailMark,
  estimateForm,
  estimateLimits,
  estimateNumberText,
  formatDate,
  formatMoney,
  formatTime,
  type HeldEstimate,
  isJobOpen,
  type JobStatus,
  markedEstimate,
  oneLine,
  taxPercentText,
} from "@jovi/shared";
import type { BadgeProps, ListRowProps, MoneyLine } from "@jovi/ui";
import { t } from "../../i18n";
import type { EstimateCheck, EstimatePageView } from "./estimate-flow";
import type { EstimateJob } from "./estimate-read";

export const centsText = (cents: number): string => formatMoney(cents as Cents);

/** "Dec 22, 2026" by the business's day. */
const dayText = (at: string, timeZone: string): string =>
  formatDate(at, { locale: DEFAULT_LOCALE, timeZone, show: "date" });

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

/** An item with no words yet is named by its place. */
const itemName = (text: string, at: number): string =>
  oneLine(text) || t("estimates.itemNumber", { number: at + 1 });

/** "2 × $45.00"; what can't be read shows as typed. */
function timesText(quantity: string, price: string): string {
  const cents = centsOfText(price);
  const shown = typeof cents === "number" ? centsText(cents) : price.trim();
  if (!quantity.trim() || !shown) return quantity.trim() || shown;
  return t("estimates.times", { quantity: quantity.trim(), price: shown });
}

export interface ItemRow {
  /** Its place: items have no id. */
  id: string;
  name: string;
  line: string;
  amount: string;
  hasProblem: boolean;
}

/** The items as rows. An item keeps its total while its quantity and price are the saved ones. */
export function itemRows({ form, shown, problems }: EstimatePageView): ItemRow[] {
  const saved = estimateForm(shown).lines;
  const wrong = Object.keys(problems);
  return form.lines.map(({ text, quantity, price }, at) => {
    const same = saved.findIndex((one) => one.quantity === quantity && one.price === price);
    const totalCents = shown?.lines[same]?.totalCents;
    const hasProblem = wrong.some((field) => field.startsWith(`lines.${at}.`));
    return {
      id: String(at),
      name: itemName(text, at),
      line: hasProblem ? t("estimates.checkItem") : timesText(quantity, price),
      amount: totalCents === undefined ? t("estimates.noAmount") : centsText(totalCents),
      hasProblem,
    };
  });
}

/** The API's totals, or "—" for each while what is typed may change them. */
export function totalLines({ form, shown, isStale }: EstimatePageView): MoneyLine[] {
  const saved = isStale ? null : shown;
  const money = (cents: number | undefined) =>
    cents === undefined ? t("estimates.noAmount") : centsText(cents);
  const rate = saved ? saved.taxBasisPoints : basisPointsOfText(form.taxPercent);
  const tax = rate ? t("estimates.taxRate", { rate: taxPercentText(rate) }) : t("estimates.tax");
  return [
    {
      key: "subtotal",
      label: t("estimates.subtotal"),
      amount: money(saved?.subtotalCents),
      look: "quiet",
    },
    { key: "tax", label: tax, amount: money(saved?.taxCents), look: "quiet" },
    { key: "total", label: t("estimates.total"), amount: money(saved?.totalCents) },
  ];
}

/** What is wrong with a field, in words that fit under it. */
export function problemText(
  field: EstimateFormField,
  problem: EstimateFormProblem | undefined,
): string | undefined {
  if (!problem) return undefined;
  const { maxQuantity, maxCents, minValidDays, maxValidDays } = estimateLimits;
  if (field === "taxPercent") return t("estimates.problem.tax");
  if (field === "validDays") {
    return t("estimates.problem.validDays", { min: minValidDays, max: maxValidDays });
  }
  if (field.endsWith(".quantity")) {
    return t("estimates.problem.quantity", { min: 1, max: maxQuantity });
  }
  if (field.endsWith(".price")) {
    if (problem === "missing") return t("estimates.problem.priceMissing");
    if (problem === "invalid") return t("estimates.problem.price");
    return t("estimates.problem.priceTooHigh", { max: centsText(maxCents) });
  }
  if (problem === "missing") return t("estimates.problem.itemMissing");
  const { noteMaxChars, lineTextMaxChars } = estimateLimits;
  return t("estimates.problem.tooLong", {
    max: field === "note" ? noteMaxChars : lineTextMaxChars,
  });
}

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
  failed: "estimates.emailFailed",
  waiting: "estimates.emailWaits",
  changed: "estimates.emailChanged",
} as const;

/** What is wrong with the last email (B532), or that it waits (B525), over the page. Over a draft it names the version before it. */
export function emailProblem({ marked, shown }: EstimatePageView, timeZone: string) {
  const mark = emailMark(marked);
  if (!marked || !mark) return null;
  const { version, emailWaitsUntil } = marked;
  const line = t(EMAIL_LINES[mark]);
  const zone = { locale: DEFAULT_LOCALE, timeZone };
  const waits =
    mark === "waiting" &&
    emailWaitsUntil &&
    t("estimates.emailWaitsBody", {
      time: formatTime(emailWaitsUntil, zone),
      day: formatDate(emailWaitsUntil, { ...zone, show: "monthDay" }),
    });
  return {
    isFailed: mark === "failed",
    line: marked.id === shown?.id ? line : t("estimates.ofVersion", { version, line }),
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
    ...(mark === "failed" && { line: t("estimates.emailFailed"), tone: "error" }),
    ...(mark === "waiting" && { line: t("estimates.emailWaits"), tone: "warning" }),
    ...(mark === "changed" && { line: t("estimates.emailChangedShort"), tone: "warning" }),
  };
}
