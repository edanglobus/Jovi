// The words of closing a job in the new look (B903, design/v4/servlex-look 9-tech): "How did Lucy pay
// $160?" with what you keep, and the blue page after it. The numbers are the API's, never the app's own.
import {
  type Cents,
  firstNameOf,
  formatMoney,
  hasNoSplit,
  type JobClose,
  type PreviewView,
} from "@jovi/shared";
import { t } from "../../i18n";
import { moneyText } from "../job-words";
import { type CloseBody, type CloseForm, customerPays } from "./close-form";
import {
  type BalanceMove,
  type ClosedSummary,
  moneySummary,
  previewOf,
  totalOf,
} from "./close-send";

/** Short, as in the question: "$160". What someone keeps always has its cents. */
export function askTitle(customerName: string | null, form: CloseForm): string {
  const amount = moneyText(customerPays(form) as Cents);
  const name = firstNameOf(customerName ?? "");
  return name ? t("close.ask.title", { name, amount }) : t("close.ask.titleNoName", { amount });
}

const money = (cents: number) => formatMoney(Math.abs(cents) as Cents);

/** Under the question. It never blocks closing. */
export function askLine(view: PreviewView): string | undefined {
  switch (view.kind) {
    case "ready": {
      if (hasNoSplit(view.preview)) return t("close.ask.allYours");
      const { techShareCents: share } = view.preview;
      return t(share < 0 ? "close.ask.loss" : "close.ask.keep", { amount: money(share) });
    }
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

export type EndWords = { title: string; line: string; notes: string[] };

const moveNote = ({ kind, cents }: BalanceMove): string[] =>
  kind === "none"
    ? []
    : [t(kind === "owed_to_you" ? "close.end.gives" : "close.end.give", { amount: money(cents) })];

/** Zero and a loss are said in words: a big "$0.00" or a minus is no good news. */
function doneWords(
  summary: Exclude<ClosedSummary, { kind: "canceled" }>,
  isWaiting = false,
): EndWords {
  const total = totalOf(summary.paid);
  const title = t(isWaiting ? "close.savedDone" : "close.end.title");
  if (summary.kind === "no_split") {
    return total === 0
      ? { title, line: t("close.end.nothing"), notes: [] }
      : {
          title: money(total),
          line: t(isWaiting ? "close.end.cameInSaved" : "close.end.cameIn"),
          notes: [],
        };
  }
  const { keepCents: keep, move } = summary;
  const notes = moveNote(move);
  if (keep > 0)
    return {
      title: money(keep),
      line: t(isWaiting ? "close.end.yoursSaved" : "close.end.yours"),
      notes,
    };
  if (keep < 0) return { title, line: t("close.end.loss", { amount: money(keep) }), notes };
  return { title, line: t(total === 0 ? "close.end.free" : "close.end.nothing"), notes };
}

/** Null: the customer canceled, which has its own page. */
export const closedWords = (close: JobClose): EndWords | null =>
  close.money ? doneWords(moneySummary(close.money)) : null;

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
  const { notes, ...words } = doneWords(moneySummary(preview), state === "waiting");
  // It was asked before they said who has the money: then nobody can say who gives whom.
  const isSamePayer = hasNoSplit(preview) || preview.paidTo === body.paidTo;
  return { ...words, notes: [...(isSamePayer ? notes : []), now] };
}
