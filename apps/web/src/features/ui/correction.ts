// A done job's correction pieces both drawers share (B240 job drawer, B241 questions drawer):
// the typed amount, "before → after" words, the save error words and the two API calls. Moved
// down from jobs. The API splits, checks and saves; this only reads, words and sends.
import {
  type Cents,
  type CorrectionPreview,
  centsOfText,
  correctJobAmount,
  formatMoney,
  isGoneCode,
  MAX_CLOSE_CENTS,
  previewJobCorrection,
  taxPercentText,
  valueOrThrow,
} from "@jovi/shared";
import { getApi } from "../../api";
import { t } from "../../i18n";
import { isNetworkFailure } from "./assign";

/** The typed new amount in cents, or null when blank, not money, or above a close's limit. */
export function correctionCents(text: string): number | null {
  const cents = centsOfText(text);
  return typeof cents === "number" && cents <= MAX_CLOSE_CENTS ? cents : null;
}

/** "$126.00 → $112.00": a saved share and its new value, as the API gives them. */
export const changeText = (before: number, after: number): string =>
  t("ui.correct.change", {
    before: formatMoney(before as Cents),
    after: formatMoney(after as Cents),
  });

type Amounts = Pick<CorrectionPreview["now"], "amountCents" | "taxBasisPoints" | "taxCents">;

/** Your side with the tax in it: you keep it, or hand it over (B718). */
export const withTax = (cents: number, { taxCents = 0 }: Pick<Amounts, "taxCents">): number =>
  cents + taxCents;

/** "Price" and "Tax 8.25%" over what the customer paid; nothing without tax. */
export const priceAndTax = ({ amountCents, taxBasisPoints, taxCents = 0 }: Amounts) =>
  taxCents === 0
    ? []
    : ([
        { key: "price", label: t("newJob.price"), value: formatMoney(amountCents as Cents) },
        {
          key: "tax",
          label: t("priced.taxRate", { rate: taxPercentText(taxBasisPoints ?? 0) }),
          value: formatMoney(taxCents as Cents),
        },
      ] as const);

// The job is no longer done, gone, or access changed: Try again would fail the same way.
const isOver = (code: string | null) => code === "illegal_status_change" || isGoneCode(code);

/** A failed save's words. */
export const correctionErrorText = (code: string | null): string =>
  isOver(code)
    ? t("ui.correct.gone")
    : t(isNetworkFailure(code) ? "ui.noAnswer" : "ui.correct.failed");

/** A done job's saved money and the split for a new amount (B240). Writes nothing. */
export const readCorrectionPreview = async (
  businessId: string,
  jobId: string,
  amountCents: number | null,
  techPercent: number | null = null,
  taxBasisPoints: number | null = null,
) =>
  valueOrThrow(
    await getApi().call(previewJobCorrection, {
      params: { jobId },
      query: {
        businessId,
        ...(amountCents === null ? {} : { amountCents }),
        ...(techPercent === null ? {} : { techPercent }),
        ...(taxBasisPoints === null ? {} : { taxBasisPoints }),
      },
    }),
  ).preview;

/**
 * The owner's correction (B240) with its reason (B259) and new tech percent (B260, null keeps
 * the saved one, as for the tax rate): one Idempotency-Key per amount, percent and reason, so Try again is safe.
 * `confirmPartsAboveAmount` (B267) is sent only when true, so the money drawer's body is unchanged.
 */
export const saveCorrection = async (
  businessId: string,
  jobId: string,
  amountCents: number,
  reason: string,
  idempotencyKey: string,
  techPercent: number | null = null,
  confirmPartsAboveAmount = false,
  taxBasisPoints: number | null = null,
) =>
  valueOrThrow(
    await getApi().call(correctJobAmount, {
      params: { jobId },
      body: {
        businessId,
        amountCents,
        reason,
        ...(techPercent === null ? {} : { techPercent }),
        ...(taxBasisPoints === null ? {} : { taxBasisPoints }),
        ...(confirmPartsAboveAmount ? { confirmPartsAboveAmount } : {}),
      },
      idempotencyKey,
    }),
  );
