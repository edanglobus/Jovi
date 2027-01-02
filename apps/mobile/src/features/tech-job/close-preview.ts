// The split preview before close (B90): the body to ask with, which answer is current, and the
// text lines. The numbers shown are the API's, never the app's own split.
// Spec: agent-os/specs/2026-12-14-2105-close-split-preview
// The wait, the asks and their answers moved down to @jovi/shared, for the web too (B321).
import {
  type Cents,
  type ClosePreview,
  customerLinesOf,
  donePreviewBody,
  firstNameOf,
  formatMoney,
  hasNoSplit,
  type PreviewBody,
  type PreviewView,
  taxOf,
  taxRateOfText,
} from "@jovi/shared";
import type { MoneyLine } from "@jovi/ui";
import { type TextKey, t } from "../../i18n";
import {
  amountCents,
  type CloseForm,
  customerPays,
  doneParts,
  extrasOf,
  ownId,
  taxInvalid,
} from "./close-form";
import { balanceMove, lineRows, noSplitLine, splitLines, taxLines } from "./close-send";
import { ownerSplitWords } from "./owner-split";

export {
  askPreview,
  CLOSE_PREVIEW_DEBOUNCE_MS,
  type PreviewBody,
  type PreviewState,
  type PreviewView,
  previewAnswered,
  startPreview,
} from "@jovi/shared";

/** The body for the preview, or null before the amount and method are set. */
export function previewBody(
  businessId: string,
  form: CloseForm,
  userId: string | null,
): PreviewBody | null {
  const { paymentMethod } = form;
  if (form.amountText === "" || !paymentMethod || taxInvalid(form)) return null;
  return donePreviewBody({
    businessId,
    paymentMethod,
    ...doneParts(form),
    ...ownId(userId),
  });
}

/**
 * Who has the money, and who paid for a part, is between a tech and the business. An owner on his own
 * job is the business (B641), and the API keeps it all as the business's: then nobody asks.
 */
export const asksWhoPaid = (
  view: PreviewView,
  person: { isForTech: boolean; hasShare: boolean },
): boolean =>
  person.isForTech || person.hasShare || (view.kind === "ready" && !hasNoSplit(view.preview));

/** Only what the customer pays in all stands out. */
const quiet = (line: MoneyLine): MoneyLine => ({ ...line, look: "quiet" });

/** The customer's own lines before the close (B1010), as the receipt will say them; null: no fee and no part price. */
export function customerCard(
  form: CloseForm,
  { jobName, customerName }: { jobName: string | undefined; customerName: string | null },
): MoneyLine[] | null {
  const lines = customerLinesOf(amountCents(form.amountText), extrasOf(form));
  if (!lines || form.amountText === "" || taxInvalid(form)) return null;
  const rate = taxRateOfText(form.taxText ?? "");
  const before = doneParts(form).amountCents;
  const name = firstNameOf(customerName);
  return [
    ...lineRows(lines, jobName).map(quiet),
    ...(rate
      ? taxLines({
          amountCents: before,
          taxBasisPoints: rate,
          taxCents: taxOf(before as Cents, rate),
        })
          .slice(0, 1)
          .map(quiet)
      : []),
    {
      key: "total",
      label: name ? t("close.namePays", { name }) : t("close.customerPays"),
      amount: money(customerPays(form)),
    },
  ];
}

export type SplitCard =
  | { kind: "split"; lines: MoneyLine[]; note: string }
  | { kind: "loading" }
  /** Nothing to say before the price and how they paid. */
  | { kind: "none" }
  | { kind: "message"; textKey: TextKey; retry: boolean };

/** What the split card shows, in an owner's words with a tech's name. It never blocks Close job. */
export function splitCard(
  view: PreviewView,
  techName: string | null = null,
  /** The tax and the total stand in the customer's card over it (B1010). */
  hasCustomerCard = false,
): SplitCard {
  switch (view.kind) {
    case "ready": {
      const { lines, note } =
        techName === null ? splitWords(view.preview) : ownerSplitWords(view.preview, techName);
      return {
        kind: "split",
        lines: hasCustomerCard
          ? lines.filter(({ key }) => key !== "tax" && key !== "total")
          : lines,
        note,
      };
    }
    case "loading":
      return { kind: "loading" };
    case "waiting":
      return { kind: "none" };
    case "failed":
      return { kind: "message", textKey: "close.preview.failed", retry: true };
    case "offline":
      return { kind: "message", textKey: "close.preview.offline", retry: false };
    case "changed":
      return {
        kind: "message",
        textKey: techName === null ? "close.changed" : "close.owner.changed",
        retry: false,
      };
  }
}

const money = (cents: number) => formatMoney(Math.abs(cents) as Cents);

/** The tax and the split as the API sent them. */
export function splitWords(preview: ClosePreview): { lines: MoneyLine[]; note: string } {
  if (hasNoSplit(preview)) {
    return {
      lines: [...taxLines(preview), noSplitLine(preview)],
      note: t("close.note.none"),
    };
  }
  const { techPartsCents, techCutCents, techPercent: percent } = preview;
  const words = { parts: money(techPartsCents), percent, cut: money(techCutCents) };
  const kind = techCutCents < 0 ? "loss" : "cut";
  return {
    lines: [
      ...taxLines(preview),
      ...splitLines(preview.techShareCents, balanceMove(preview.balanceChangeCents)),
    ],
    note: t(techPartsCents === 0 ? `close.note.${kind}` : `close.note.parts_${kind}`, words),
  };
}
