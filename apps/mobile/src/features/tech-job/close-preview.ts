// The split preview before close (B90): the body to ask with, which answer is current, and the
// text lines. The numbers shown are the API's, never the app's own split.
// Spec: agent-os/specs/2026-12-14-2105-close-split-preview
// The wait, the asks and their answers moved down to @jovi/shared, for the web too (B321).
import {
  type Cents,
  type ClosePreview,
  donePreviewBody,
  type PreviewBody,
  type PreviewView,
} from "@jovi/shared";
import type { TextKey } from "../../i18n";
import { amountCents, type CloseForm } from "./close-form";
import { balanceMove } from "./close-send";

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
export function previewBody(businessId: string, form: CloseForm): PreviewBody | null {
  if (form.amountText === "" || !form.paymentMethod) return null;
  const { parts, paymentMethod, paidTo } = form;
  return donePreviewBody({
    businessId,
    amountCents: amountCents(form.amountText),
    parts,
    paymentMethod,
    paidTo,
  });
}

export type PreviewCard =
  | {
      kind: "split";
      collectedCents: Cents;
      partsBackCents: Cents;
      cutCents: Cents;
      percent: number;
    }
  | { kind: "loading" }
  | { kind: "message"; textKey: TextKey; retry: boolean };

/** What the Parts used card shows. It never blocks Continue. */
export function previewCard(view: PreviewView): PreviewCard {
  switch (view.kind) {
    case "ready":
      return {
        kind: "split",
        collectedCents: view.preview.amountCents as Cents,
        partsBackCents: view.preview.techPartsCents as Cents,
        cutCents: view.preview.techCutCents as Cents,
        percent: view.preview.techPercent,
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
      return { kind: "message", textKey: "close.changed", retry: false };
  }
}

const moveKeys = {
  you_owe: "close.preview.move.you_owe",
  owed_to_you: "close.preview.move.owed_to_you",
  none: "close.preview.move.none",
} as const satisfies Record<string, TextKey>;

/** Check and close: "You keep", the balance line and "How it's split", from the API's answer. */
export function checkLines(preview: ClosePreview) {
  const move = balanceMove(preview.balanceChangeCents);
  return {
    keepCents: preview.techShareCents as Cents,
    move: { textKey: moveKeys[move.kind], cents: move.cents },
    howSplit: {
      textKey: "close.preview.howSplit" as const,
      params: { tech: preview.techPercent, business: 100 - preview.techPercent },
    },
  };
}
