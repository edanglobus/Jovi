// The split preview before close (B90): the body to ask with, which answer is current, and the
// text lines. The numbers shown are the API's, never the app's own split.
// Spec: agent-os/specs/2026-12-14-2105-close-split-preview
// The wait, the asks and their answers moved down to @jovi/shared, for the web too (B321).
import {
  type Cents,
  type ClosePreview,
  donePreviewBody,
  formatMoney,
  hasNoSplit,
  type PreviewBody,
  type PreviewView,
} from "@jovi/shared";
import type { MoneyLine } from "@jovi/ui";
import { type TextKey, t } from "../../i18n";
import { type CloseForm, doneParts, ownId, taxInvalid } from "./close-form";
import { balanceMove, noSplitLine, splitLines, taxLines } from "./close-send";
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

export type SplitCard =
  | { kind: "split"; lines: MoneyLine[]; note: string }
  | { kind: "loading" }
  /** Nothing to say before the price and how they paid. */
  | { kind: "none" }
  | { kind: "message"; textKey: TextKey; retry: boolean };

/** What the split card shows, in an owner's words with a tech's name. It never blocks Close job. */
export function splitCard(view: PreviewView, techName: string | null = null): SplitCard {
  switch (view.kind) {
    case "ready":
      return {
        kind: "split",
        ...(techName === null ? splitWords(view.preview) : ownerSplitWords(view.preview, techName)),
      };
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
