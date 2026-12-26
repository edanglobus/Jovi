// The questions drawer's "Accept and pay" (B241, Edan issue 282, design Money / Fix request / Accept
// and pay): who may answer, the reason sent, when the button is on, the ask card's words and the
// failed save's words. The API splits, checks and saves; the saved correction answers the ask.
// Spec: agent-os/specs/2026-12-20-1926-web-fix-request-accept-pay
import {
  type BusinessActions,
  type Cents,
  type CorrectionPreview,
  cleanLines,
  DEFAULT_LOCALE,
  type FixRequest,
  formatMoney,
  formatTime,
  MAX_CORRECTION_REASON,
} from "@jovi/shared";
import { personName, t } from "../../i18n";
import { changeText, correctionCents, correctionErrorText, priceAndTax, withTax } from "../ui";

/** Display only: the page's business also lets this person change a closed job's amount. */
export const mayAccept = (businesses: BusinessActions, businessId: string | null): boolean =>
  businessId !== null && (businesses[businessId] ?? []).includes("job.change_amount_after_close");

/** The ask's reason chip words: "Wrong price". */
export const reasonName = (ask: FixRequest): string => t(`money.questions.reason.${ask.reason}`);

/**
 * The tech's note as the correction's reason, cut to fit; no note: the reason chip's words.
 * Cleaned: a note may be older than the contract's rule, and the cut can halve an emoji.
 */
export function acceptReason(ask: FixRequest): string {
  const note = cleanLines(ask.note ?? "");
  if (note === "") return reasonName(ask);
  if (note.length <= MAX_CORRECTION_REASON) return note;
  return `${cleanLines(note.slice(0, MAX_CORRECTION_REASON - 1))}…`;
}

/** Accept and pay is on for a valid amount that differs from the saved one. */
export function canAccept(text: string, preview: CorrectionPreview | undefined): boolean {
  const cents = correctionCents(text);
  return preview !== undefined && cents !== null && cents !== preview.now.amountCents;
}

/** A failed save's words; parts above the amount has no confirm here yet (B267). */
export const acceptErrorText = (code: string | null): string =>
  code === "parts_above_amount_not_confirmed"
    ? t("money.accept.partsAbove")
    : correctionErrorText(code);

const money = (cents: number) => formatMoney(cents as Cents);

export type AnswerLine = { label: string; value: string };

/** "Dani asked about this job at 9:40 AM", in the business zone. */
export const askedLine = (ask: FixRequest, timeZone: string): string =>
  t("money.accept.asked", {
    name: personName(ask.techName),
    time: formatTime(ask.createdAt, { locale: DEFAULT_LOCALE, timeZone }),
  });

/** The saved money: "Customer paid now", with its price and tax when there is one, "Dani gets now". */
export const nowLines = (ask: FixRequest, preview: CorrectionPreview): AnswerLine[] => [
  ...priceAndTax(preview.now).map(({ label, value }) => ({ label, value })),
  {
    label: t("money.accept.paidNow"),
    value: money(withTax(preview.now.amountCents, preview.now)),
  },
  {
    label: t("money.accept.getsNow", { name: personName(ask.techName) }),
    value: money(preview.now.techShareCents),
  },
];

/** The new split, "before → after", as the API gives it; none before an answer. */
export function changeLines(ask: FixRequest, preview: CorrectionPreview): AnswerLine[] {
  const { now, after } = preview;
  if (!after) return [];
  return [
    {
      label: t("money.accept.gets", { name: personName(ask.techName) }),
      value: changeText(now.techShareCents, after.techShareCents),
    },
    {
      label: t("money.accept.keeps"),
      value: changeText(
        withTax(now.businessKeepsCents, now),
        withTax(after.businessKeepsCents, after),
      ),
    },
  ];
}
