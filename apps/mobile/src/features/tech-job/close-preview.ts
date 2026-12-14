// The split preview before close (B90): the body to ask with, which answer is current, and the
// text lines. The numbers shown are the API's, never the app's own split.
// Spec: agent-os/specs/2026-12-14-2105-close-split-preview
import type { ApiResult, Cents, ClosePreview, previewJobClose } from "@jovi/shared";
import type { TextKey } from "../../i18n";
import { amountCents, type CloseForm } from "./close-form";
import { balanceMove } from "./close-send";

/** Ask again this long after the last change of amount, method, paid to or parts. */
export const CLOSE_PREVIEW_DEBOUNCE_MS = 300;

export type PreviewBody = (typeof previewJobClose)["body"]["_input"];

/** The body for the preview, or null before the amount and method are set. */
export function previewBody(businessId: string, form: CloseForm): PreviewBody | null {
  if (form.amountText === "" || !form.paymentMethod) return null;
  return {
    businessId,
    amountCents: amountCents(form.amountText),
    parts: form.parts.map((part) => ({
      name: part.name.trim(),
      quantity: part.count,
      costCents: part.eachCents * part.count,
      paidBy: part.paidBy,
    })),
    paymentMethod: form.paymentMethod,
    paidTo: form.paidTo,
  };
}

export type PreviewView =
  | { kind: "waiting" }
  | { kind: "loading" }
  | { kind: "ready"; preview: ClosePreview }
  | { kind: "failed" }
  | { kind: "offline" }
  /** 404 or 409: the job moved on or is no longer the tech's. */
  | { kind: "changed" };

export interface PreviewState {
  /** The ticket of the newest ask; any other answer is old and dropped. */
  current: number | null;
  last: number;
  view: PreviewView;
}

export const startPreview = (): PreviewState => ({
  current: null,
  last: 0,
  view: { kind: "waiting" },
});

/** A new ask for this body, or none (and old answers dropped) when the body is not ready. */
export function askPreview(
  state: PreviewState,
  body: PreviewBody | null,
): { state: PreviewState; ticket: number | null } {
  if (!body) return { state: { ...state, current: null, view: { kind: "waiting" } }, ticket: null };
  const ticket = state.last + 1;
  return { state: { current: ticket, last: ticket, view: { kind: "loading" } }, ticket };
}

export function previewAnswered(
  state: PreviewState,
  ticket: number,
  result: ApiResult<{ preview: ClosePreview }>,
): PreviewState {
  if (ticket !== state.current) return state;
  return { ...state, view: viewOf(result) };
}

function viewOf(result: ApiResult<{ preview: ClosePreview }>): PreviewView {
  if (result.ok) return { kind: "ready", preview: result.value.preview };
  switch (result.error.code) {
    case "not_found":
    case "illegal_status_change":
      return { kind: "changed" };
    case "service_unavailable":
      return { kind: "offline" };
    default:
      return { kind: "failed" };
  }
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
