// The words of closing a job in the new look (B903, design/v4/servlex-look 9-tech): "How did Lucy pay
// $160?" with what you keep, and the blue page after it. The numbers are the API's, never the app's own.
import {
  type ClosedWords,
  closeAskLine,
  closeAskTitle,
  hasNoSplit,
  type JobClose,
  type PreviewView,
  closedWords as sharedWords,
} from "@jovi/shared";
import { t } from "../../i18n";
import { type CloseBody, type CloseForm, customerPays } from "./close-form";
import { previewOf } from "./close-send";

export const askTitle = (customerName: string | null, form: CloseForm): string =>
  closeAskTitle(customerName, customerPays(form), t);

/** Under the question. It never blocks closing. */
export function askLine(view: PreviewView): string | undefined {
  switch (view.kind) {
    case "ready":
      return closeAskLine(view.preview, t);
    case "loading":
      return t("close.preview.loading");
    case "offline":
      return t("close.preview.offline");
    case "failed":
      return t("close.preview.failed");
    case "changed":
    case "waiting":
      return undefined;
  }
}

export type EndWords = ClosedWords;

/** Null: the customer canceled, which has its own page. */
export const closedWords = (close: JobClose): EndWords | null =>
  close.money ? sharedWords(close.money, t) : null;

/** Closed with no signal: what they keep, when the API said it before the signal went. Refused: nothing is theirs yet. */
export function savedWords(
  body: Extract<CloseBody, { result: "done" }>,
  view: PreviewView,
  { hasShare, state }: { hasShare: boolean; state: "waiting" | "sent" | "refused" },
): EndWords {
  const now = t(`close.savedNow.${state}`);
  if (state === "refused") return { title: t("close.end.notClosed"), line: now, notes: [] };
  const preview = previewOf(body, view);
  if (!preview) {
    const later = hasShare ? [t("close.savedSplitLater")] : [];
    return { title: t("close.savedDone"), line: now, notes: later };
  }
  const { notes, ...words } =
    state === "waiting"
      ? sharedWords(preview, t, {
          title: t("close.savedDone"),
          yours: t("close.end.yoursSaved"),
          cameIn: t("close.end.cameInSaved"),
        })
      : sharedWords(preview, t);
  // It was asked before they said who has the money: then nobody can say who gives whom.
  const isSamePayer = hasNoSplit(preview) || preview.paidTo === body.paidTo;
  return { ...words, notes: [...(isSamePayer ? notes : []), now] };
}
