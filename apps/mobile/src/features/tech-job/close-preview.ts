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
import { amountCents, type CloseForm, ownId } from "./close-form";
import { balanceMove, noSplitLine, splitLines } from "./close-send";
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
  if (form.amountText === "" || !form.paymentMethod) return null;
  const { parts, paymentMethod, paidTo } = form;
  return donePreviewBody({
    businessId,
    amountCents: amountCents(form.amountText),
    parts,
    paymentMethod,
    paidTo,
    ...ownId(userId),
  });
}

export type SplitCard =
  | { kind: "split"; lines: MoneyLine[]; note: string }
  | { kind: "loading" }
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
      return { kind: "message", textKey: "close.preview.waiting", retry: false };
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

/** The split as the API sent it, no sums here. */
export function splitWords(preview: ClosePreview): { lines: MoneyLine[]; note: string } {
  if (hasNoSplit(preview)) {
    return { lines: [noSplitLine(preview.amountCents)], note: t("close.note.none") };
  }
  const { techPartsCents, techCutCents, techPercent: percent } = preview;
  const words = { parts: money(techPartsCents), percent, cut: money(techCutCents) };
  const kind = techCutCents < 0 ? "loss" : "cut";
  return {
    lines: splitLines(preview.techShareCents, balanceMove(preview.balanceChangeCents)),
    note: t(techPartsCents === 0 ? `close.note.${kind}` : `close.note.parts_${kind}`, words),
  };
}
