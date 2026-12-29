// Close the job in the side panel (B321): when it shows, the form, the split and each answer in
// words. The split is the API's; the rules both apps share are in @jovi/shared `close-job`.
// Spec: agent-os/specs/2026-12-23-0016-web-close-job
import {
  type Cents,
  type ClosePlan,
  type ClosePreview,
  formatMoney,
  hasNoSplit,
  isGoneCode,
  type MethodPick,
  type MoneyParty,
  needsPartsConfirm,
  type PartDraft,
  type PaymentMethod,
  partsTotals,
  pickMethod,
  taxOf,
  taxPercentText,
  taxRateOfText,
  taxRateText,
} from "@jovi/shared";
import type { DrawerLine } from "@jovi/ui/web";
import { t } from "../../i18n";
import { correctionCents, isNetworkFailure } from "../ui";

export { type CloseRights, closeShown } from "@jovi/shared";

const money = (cents: number) => formatMoney(cents as Cents);

/** A part being typed, before it is added. */
export interface TypedPart {
  name: string;
  price: string;
  paidBy: MoneyParty;
  /** Add was pressed: say what is missing. */
  tried: boolean;
}

export const EMPTY_PART: TypedPart = { name: "", price: "", paidBy: "business", tried: false };

export interface CloseDraft extends MethodPick {
  amount: string;
  /** Until it is typed in, the amount is the job's quote, also after Edit job. */
  amountTyped: boolean;
  /** Tax on top as typed, "8.25%"; until it is typed in, the job's or the business's rate (B719). */
  tax: string;
  taxTyped: boolean;
  /** The customer pays later (B933): no way they paid, and maybe no price yet. */
  notPaid: boolean;
  /** Other is open and shows Check and Venmo. */
  other: boolean;
  parts: PartDraft[];
  partsOpen: boolean;
  part: TypedPart | null;
  /** For whoever goes there next (B866). The customer never sees it. */
  nextTime: string;
}

/** How they paid is never guessed. */
export const START_CLOSE: CloseDraft = {
  amount: "",
  amountTyped: false,
  tax: "",
  taxTyped: false,
  notPaid: false,
  other: false,
  paymentMethod: null,
  paidTo: "tech",
  paidToByHand: false,
  parts: [],
  partsOpen: false,
  part: null,
  nextTime: "",
};

export const withQuote = (draft: CloseDraft, quotedPriceCents: number | null): CloseDraft => {
  if (draft.amountTyped) return draft;
  const amount = quotedPriceCents === null ? "" : (quotedPriceCents / 100).toFixed(2);
  return { ...draft, amount };
};

export const withRate = (draft: CloseDraft, rate: number | null): CloseDraft =>
  draft.taxTyped ? draft : { ...draft, tax: taxRateText(rate) };

/** The form opened again for another tech: what the last one had or paid is not the new one's. */
export const forAnotherTech = (draft: CloseDraft): CloseDraft => {
  const { other, paymentMethod, paidTo, paidToByHand } =
    draft.paidTo === "tech" ? START_CLOSE : draft;
  return {
    ...draft,
    other,
    paymentMethod,
    paidTo,
    paidToByHand,
    parts: draft.parts.filter((part) => part.paidBy === "business"),
    part: draft.part?.paidBy === "business" ? draft.part : null,
  };
};

type How = "cash" | "card" | "zelle" | "other" | "not_paid";

export const howOptions = () => [
  ...(["cash", "card", "zelle"] as const).map((value) => ({
    value,
    label: t(`jobs.payment.${value}`),
  })),
  { value: "other" as const, label: t("jobs.cancel.other") },
  { value: "not_paid" as const, label: t("jobs.list.notPaid") },
];

export const otherOptions = () =>
  (["check", "venmo"] as const).map((value) => ({ value, label: t(`jobs.payment.${value}`) }));

export const howOf = ({ notPaid, other, paymentMethod }: CloseDraft): How | null => {
  if (notPaid) return "not_paid";
  return other ? "other" : (paymentMethod as "cash" | "card" | "zelle" | null);
};

/** Other clears the method until Check or Venmo is picked. */
export const pickHow = (draft: CloseDraft, how: How): CloseDraft =>
  how === "other" || how === "not_paid"
    ? { ...draft, other: how === "other", notPaid: how === "not_paid", paymentMethod: null }
    : { ...pickMethod(draft, how), other: false, notPaid: false };

export const pickOther = (draft: CloseDraft, method: PaymentMethod): CloseDraft =>
  pickMethod(draft, method);

/** An answer to "How did Omar pay?": it says all that the question asks (B905). */
export type PayAnswer = Exclude<How, "other"> | "check" | "venmo";
export const payWith = (draft: CloseDraft, answer: PayAnswer): CloseDraft =>
  answer === "check" || answer === "venmo"
    ? pickOther(pickHow(draft, "other"), answer)
    : pickHow(draft, answer);

/** What the customer pays, tax and all; null while the amount or the tax can't be read. */
export function customerPays({ amount, tax }: Pick<CloseDraft, "amount" | "tax">): number | null {
  const cents = correctionCents(amount);
  const rate = taxRateOfText(tax);
  if (cents === null || rate === undefined) return null;
  return cents + taxOf(cents as Cents, rate);
}

export const amountInvalid = ({ amount }: CloseDraft): boolean =>
  amount.trim() !== "" && correctionCents(amount) === null;

export const taxInvalid = ({ tax }: CloseDraft): boolean => taxRateOfText(tax) === undefined;

export const isQuote = ({ amount }: CloseDraft, quotedPriceCents: number | null): boolean =>
  quotedPriceCents !== null && correctionCents(amount) === quotedPriceCents;

/** What the form would close with, for the tech it opened with; null while the amount or the
 * method is missing. Not paid goes without both, but never with an amount that can't be read. */
export function closeOf(
  businessId: string,
  draft: CloseDraft,
  tech: { techId: string | null } | null,
): ClosePlan | null {
  const amountCents = correctionCents(draft.amount);
  const taxBasisPoints = taxRateOfText(draft.tax);
  const { parts, paymentMethod, paidTo, nextTime: nextTimeNote } = draft;
  if (taxBasisPoints === undefined) return null;
  const all = {
    businessId,
    parts,
    taxBasisPoints,
    ...(tech?.techId && { techId: tech.techId }),
    nextTimeNote,
  };
  if (draft.notPaid)
    return amountInvalid(draft) ? null : { ...all, amountCents, paymentMethod: null };
  if (amountCents === null || paymentMethod === null) return null;
  return { ...all, amountCents, paymentMethod, paidTo };
}

/** The price for one in cents; null when it is not a price a part can have. */
export const partPriceCents = (part: TypedPart): number | null =>
  correctionCents(part.price) || null;

/** Typed but never added: it must not be lost in a close. */
export const partWaits = ({ part }: CloseDraft): boolean =>
  part !== null && (part.name.trim() !== "" || part.price.trim() !== "");

/** What Close job does: the typed part first, then the parts question, then the send. */
export function nextStep(
  draft: CloseDraft,
  close: ClosePlan,
  confirmed: boolean,
): "part_waits" | "confirm" | "send" {
  if (partWaits(draft)) return "part_waits";
  return !confirmed && needsPartsConfirm(close.amountCents, close.parts) ? "confirm" : "send";
}

export function partsRow(parts: PartDraft[], techName: string): { title: string; line: string } {
  const { lines, totalCents, businessPaidCents } = partsTotals(parts);
  const onlyTech = lines > 0 && businessPaidCents === 0;
  return {
    title: onlyTech ? t("jobs.close.partsTheyPaid", { name: techName }) : t("jobs.close.parts"),
    line:
      lines === 0
        ? t("jobs.close.optional")
        : t("jobs.close.partsCount", { count: lines, cost: money(totalCents) }),
  };
}

export const partEach = (part: PartDraft, payer: string | null): string => {
  const price = money(part.eachCents);
  return payer === null
    ? t("jobs.close.partEach", { price })
    : t("jobs.close.partLine", { price, name: payer });
};

/** Under Not paid: what comes later. `techName` null: an owner's own job, with nothing to split. */
export function laterHint({ amount }: CloseDraft, techName: string | null): string {
  if (amount.trim() === "") return t("jobs.close.noPriceYet");
  return techName === null
    ? t("jobs.close.closedNotPaidBody")
    : t("jobs.close.shareLater", { name: techName });
}

/** "Close job · $140.73": what the customer pays, tax and all. Summed here: it shows before the preview. */
export function sendLabel(draft: CloseDraft): string {
  if (draft.notPaid) return t("jobs.close.sendNotPaid");
  const cents = customerPays(draft);
  return cents === null
    ? t("jobs.close.send")
    : t("jobs.close.sendAmount", { amount: money(cents) });
}

/** "Tax 8.25%" and what the customer pays with it; nothing without tax. */
export function taxLines({
  taxBasisPoints,
  taxCents = 0,
  totalCents = 0,
}: Pick<ClosePreview, "taxBasisPoints" | "taxCents" | "totalCents">): DrawerLine[] {
  if (taxCents === 0) return [];
  const rate = taxPercentText(taxBasisPoints ?? 0);
  return [
    { key: "tax", label: t("priced.taxRate", { rate }), value: money(taxCents) },
    { key: "total", label: t("jobs.close.customerPays"), value: money(totalCents) },
  ];
}

/** Below zero a share is money paid, so the words turn around: no line ever has a minus. */
function shareLabels(techHasIt: boolean, hasBusinessParts: boolean) {
  return techHasIt
    ? ({
        tech: ["jobs.money.keeps", "jobs.close.paysOnTop"],
        you: ["jobs.money.givesYou", "jobs.money.youGive"],
      } as const)
    : ({
        tech: ["jobs.money.youGive", "jobs.money.givesYou"],
        // The business's share holds the parts it paid, so it is more than what the business keeps.
        you: [
          hasBusinessParts ? "jobs.close.shareWithParts" : "jobs.money.youKeep",
          "jobs.close.youPayOnTop",
        ],
      } as const);
}

function noteWords(preview: ClosePreview, name: string): string {
  const { techPartsCents, techCutCents, techPercent: percent } = preview;
  const cut = { name, percent, cut: money(Math.abs(techCutCents)) };
  const loss = techCutCents < 0;
  if (techPartsCents === 0) return t(loss ? "jobs.close.noteLoss" : "jobs.close.note", cut);
  const parts = money(techPartsCents);
  return t(loss ? "jobs.close.notePartsLoss" : "jobs.close.noteParts", { ...cut, parts });
}

/** The split as the API sent it. The tax goes with your side: you keep it, or hand it over. */
export function splitWords(
  preview: ClosePreview,
  name: string,
): { lines: DrawerLine[]; note: string } {
  const tax = taxLines(preview);
  const yours = preview.businessShareCents + (preview.taxCents ?? 0);
  if (hasNoSplit(preview)) {
    // The whole amount, parts and all: not what is left after them.
    const value = money(yours);
    return {
      lines: [
        ...tax,
        { key: "you", label: t("jobs.close.toYourBusiness"), value, look: "positive" },
      ],
      note: t("jobs.close.noteNoSplit"),
    };
  }
  const { techShareCents, partsCents, techPartsCents } = preview;
  const labels = shareLabels(preview.paidTo === "tech", partsCents > techPartsCents);
  return {
    lines: [
      ...tax,
      {
        key: "tech",
        label: t(labels.tech[techShareCents < 0 ? 1 : 0], { name }),
        value: money(Math.abs(techShareCents)),
      },
      {
        key: "you",
        label: t(labels.you[yours < 0 ? 1 : 0], { name }),
        value: money(Math.abs(yours)),
        // Green is money that comes to you: a loss stays dark.
        ...(yours >= 0 && { look: "positive" as const }),
      },
    ],
    note: noteWords(preview, name),
  };
}

export interface CloseFailure {
  title: string;
  body: string;
  /** Try again can help. */
  retry: boolean;
}

const failure = (body: string, retry: boolean): CloseFailure => ({
  title: t("jobs.close.failed"),
  body,
  retry,
});

/** No answer, or the server broke after it may have saved: a close or a photo may be in by now. */
export const mayHaveSaved = (code: string | null): boolean =>
  isNetworkFailure(code) || code === "internal_error";

/** Why the close failed, by error code (null: it never got an answer). */
export function closeFailure(code: string | null): CloseFailure {
  if (isNetworkFailure(code)) return failure(t("jobs.close.noAnswer"), true);
  if (code === "rate_limited") return failure(t("jobs.close.tooMany"), true);
  if (isGoneCode(code)) return failure(t("jobs.close.refused"), false);
  if (code === "validation_failed") return failure(t("jobs.close.badValues"), false);
  if (code === "invoice_paid") return failure(t("jobs.close.invoicePaid"), false);
  return failure(t("jobs.close.other"), true);
}

/** The upload was sent whole, but whether the API kept it is not known. */
export const PHOTO_MAYBE_SAVED = "photo_maybe_saved";

/** The photo goes first: when it fails, the job stays open. */
export function photoFailure(code: string | null): CloseFailure {
  if (code === PHOTO_MAYBE_SAVED) {
    return {
      title: t("jobs.close.photoMaybeSaved"),
      body: t("jobs.close.photoMaybeSavedBody"),
      retry: true,
    };
  }
  const refused = isGoneCode(code);
  return {
    title: t("jobs.close.photoFailed"),
    body: t(refused ? "jobs.close.photoRefused" : "jobs.close.photoFailedBody"),
    retry: !refused,
  };
}

/** The button does nothing until the typed part is added or cleared, and says so. */
export const partWaitsFailure = (): CloseFailure => ({
  title: t("jobs.close.partWaits"),
  body: t("jobs.close.partWaitsBody"),
  retry: false,
});

export type FailedStep = { step: "photo" | "close"; code: string | null };

/** A close that failed after its panel closed: names the job and why, for the page. `changed` is
 * what to say when the job moved on: an older try may have closed it. */
export function lateCloseFailure(
  job: string,
  { step, code }: FailedStep,
  changed: string,
): { title: string; reason: string } {
  const title = t("jobs.close.lateFailed", { job });
  if (code === "illegal_status_change" || code === "not_found") {
    return { title, reason: changed };
  }
  if (code === PHOTO_MAYBE_SAVED) return { title, reason: t("jobs.close.latePhotoMaybeSaved") };
  if (step === "photo") return { title, reason: t("jobs.close.photoFailed") };
  if (isNetworkFailure(code)) return { title, reason: t("jobs.close.lateNoAnswer") };
  if (mayHaveSaved(code)) return { title, reason: t("jobs.close.lateMaybe") };
  if (code === "parts_above_amount_not_confirmed") {
    return { title, reason: t("jobs.close.partsCostMore") };
  }
  const { retry, body } = closeFailure(code);
  return { title, reason: retry ? t("jobs.close.lateOther") : body };
}
