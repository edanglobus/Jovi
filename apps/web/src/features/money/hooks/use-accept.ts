// The questions drawer's answer (B241): which ask is open (the only one at once, else the one
// picked from the list), its preview (saved money, then the split for the typed amount, asked
// 250 ms after the last key), the typed amount and Accept and pay. One Idempotency-Key per ask
// and amount, so Try again never corrects twice. A save reads every money and jobs query again.
import { type CorrectionPreview, codeOf, type FixRequest, isGoneCode } from "@jovi/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import {
  correctionCents,
  readCorrectionPreview,
  saveCorrection,
  useSettled,
  useUnlessRefused,
} from "../../ui";
import { acceptErrorText, acceptReason, canAccept } from "../accept";
import { moneyKey } from "../api";

export type AcceptPreviewView =
  | { state: "loading" }
  | { state: "error"; onRetry: () => void }
  | { state: "ready"; preview: CorrectionPreview };

/** auto: the only open ask opens at once; list: the list shows; else the picked ask. */
type Mode = "auto" | "list" | { askId: string };
type Sent = { askId: string; cents: number; key: string };

export type AcceptView = {
  /** The person may answer here (display only, the API decides). */
  allowed: boolean;
  /** The ask whose answer view shows, else undefined (the list shows). */
  ask: FixRequest | undefined;
  /** The ask was picked from the list, so Cancel goes back to it. */
  picked: boolean;
  preview: AcceptPreviewView;
  amount: string;
  amountInvalid: boolean;
  canSend: boolean;
  saving: boolean;
  failed: string | null;
  onPick: (askId: string) => void;
  onBack: () => void;
  onAmount: (text: string) => void;
  onSend: () => void;
  /** The drawer closed or opened again: start from the only ask or the list. */
  reset: () => void;
};

function openAsk(mode: Mode, asks: readonly FixRequest[] | undefined): FixRequest | undefined {
  if (!asks) return undefined;
  if (typeof mode === "object") return asks.find((one) => one.id === mode.askId);
  return mode === "auto" && asks.length === 1 ? asks[0] : undefined;
}

export function useAccept(
  businessId: string | null,
  allowed: boolean,
  asks: readonly FixRequest[] | undefined,
): AcceptView {
  const queryClient = useQueryClient();
  const [mode, setMode] = useState<Mode>("auto");
  const [amount, setAmount] = useState("");
  const [failed, setFailed] = useState<string | null>(null);
  const sent = useRef<Sent | null>(null);
  const ask = businessId !== null && allowed ? openAsk(mode, asks) : undefined;
  const askId = ask?.id ?? null;
  const jobId = ask?.jobId ?? null;
  // Another business or ask starts clean, set during render so A's amount never shows on B.
  const [shown, setShown] = useState({ businessId, askId });
  if (shown.businessId !== businessId || shown.askId !== askId) {
    if (shown.businessId !== businessId) setMode("auto");
    setShown({ businessId, askId });
    setAmount("");
    setFailed(null);
    sent.current = null;
  }
  const settled = useSettled(correctionCents(amount));
  // A cleared or broken amount asks for no split at once, so no stale split shows.
  const asked = correctionCents(amount) === null ? null : settled;

  const query = useQuery({
    queryKey: [...moneyKey(businessId ?? ""), "correction", jobId, asked],
    queryFn: () => readCorrectionPreview(businessId as string, jobId as string, asked),
    enabled: ask !== undefined,
    staleTime: 0,
    gcTime: 0,
    // The saved money stays on screen while the next split loads, never another job's.
    placeholderData: (previous, previousQuery) =>
      previousQuery?.queryKey[3] === jobId ? previous : undefined,
  });

  const readAgain = (ofBusiness: string) => {
    void queryClient.invalidateQueries({ queryKey: moneyKey(ofBusiness) });
    void queryClient.invalidateQueries({ queryKey: ["jobs"] });
  };
  const mutation = useMutation({
    mutationFn: (save: Sent & { businessId: string; jobId: string; reason: string }) =>
      saveCorrection(save.businessId, save.jobId, save.cents, save.reason, save.key),
    onSuccess: (_answer, save) => {
      sent.current = null;
      setAmount("");
      setFailed(null);
      setMode("list");
      readAgain(save.businessId);
    },
    onError: (error, save) => {
      const code = codeOf(error);
      setFailed(acceptErrorText(code));
      if (isGoneCode(code)) readAgain(save.businessId);
    },
  });

  const split = useUnlessRefused(query, `${businessId} ${jobId}`);
  let preview: AcceptPreviewView = { state: "loading" };
  if (split) preview = { state: "ready", preview: split };
  else if (query.isError) preview = { state: "error", onRetry: () => void query.refetch() };
  const canSend = ask !== undefined && canAccept(amount, split) && !mutation.isPending;
  return {
    allowed,
    ask,
    picked: typeof mode === "object",
    preview,
    amount,
    amountInvalid: amount.trim() !== "" && correctionCents(amount) === null,
    canSend,
    saving: mutation.isPending,
    failed,
    onPick: (id) => setMode({ askId: id }),
    onBack: () => setMode("list"),
    onAmount: (text) => {
      setAmount(text);
      setFailed(null);
    },
    onSend: () => {
      const cents = correctionCents(amount);
      if (!canSend || ask === undefined || businessId === null || cents === null) return;
      const last = sent.current;
      if (last?.askId !== ask.id || last.cents !== cents) {
        sent.current = { askId: ask.id, cents, key: crypto.randomUUID() };
      }
      mutation.mutate({
        ...(sent.current as Sent),
        businessId,
        jobId: ask.jobId,
        reason: acceptReason(ask),
      });
    },
    reset: () => {
      setMode("auto");
      mutation.reset();
    },
  };
}
