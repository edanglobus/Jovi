// The open job's correction (B240): the preview (saved money, then the split for the typed
// amount, asked 250 ms after the last key), the typed amount, the reason (B259) and Save. One
// Idempotency-Key per typed amount and reason, so Try again never corrects twice. A save reads
// every jobs query again.
import type { CorrectionPreview, JobListItem } from "@jovi/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { codeOf } from "../../../api-failure";
import { SEARCH_DEBOUNCE_MS } from "../../ui";
import { readCorrectionPreview, saveCorrection } from "../api";
import {
  canSaveCorrection,
  correctionCents,
  correctionErrorText,
  showsCorrection,
} from "../correction";

export type CorrectionPreviewView =
  | { state: "loading" }
  | { state: "error"; onRetry: () => void }
  | { state: "ready"; preview: CorrectionPreview };

export type CorrectionView =
  | { shown: false }
  | {
      shown: true;
      preview: CorrectionPreviewView;
      amount: string;
      amountInvalid: boolean;
      reason: string;
      canSave: boolean;
      saving: boolean;
      failed: string | null;
      onAmount: (text: string) => void;
      onReason: (text: string) => void;
      onSave: () => void;
    };

/** The typed cents, once the owner stops typing for the search's debounce. */
function useSettledCents(amount: string): number | null {
  const cents = correctionCents(amount);
  const [settled, setSettled] = useState(cents);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(cents), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [cents]);
  return settled;
}

export function useCorrection(
  businessId: string | null,
  job: JobListItem | undefined,
  actions: readonly string[],
): CorrectionView {
  const queryClient = useQueryClient();
  const shown = businessId !== null && job !== undefined && showsCorrection(job, actions);
  const jobId = job?.id ?? null;
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [failed, setFailed] = useState<string | null>(null);
  // The key of the last save and what it sent: the same amount and reason again reuse it.
  const sent = useRef<{ cents: number; reason: string; key: string } | null>(null);
  // Another job starts clean, set during render so its drawer never shows A's amount.
  const [shownJob, setShownJob] = useState(jobId);
  if (shownJob !== jobId) {
    setShownJob(jobId);
    setAmount("");
    setReason("");
    setFailed(null);
    sent.current = null;
  }
  const settled = useSettledCents(amount);
  // A cleared or broken amount asks for no split at once, so no stale split shows.
  const asked = correctionCents(amount) === null ? null : settled;

  const query = useQuery({
    queryKey: ["jobs", "correction", businessId, jobId, asked],
    queryFn: () => readCorrectionPreview(businessId as string, jobId as string, asked),
    enabled: shown,
    staleTime: 0,
    gcTime: 0,
    // The saved money stays on screen while the next split loads, never another job's.
    placeholderData: (previous, previousQuery) =>
      previousQuery?.queryKey[3] === jobId ? previous : undefined,
  });

  const mutation = useMutation({
    mutationFn: (save: { cents: number; reason: string; key: string }) =>
      saveCorrection(businessId as string, jobId as string, save.cents, save.reason, save.key),
    onSuccess: () => {
      sent.current = null;
      setAmount("");
      setReason("");
      setFailed(null);
      void queryClient.invalidateQueries({ queryKey: ["jobs"] });
    },
    onError: (error) => setFailed(correctionErrorText(codeOf(error))),
  });

  if (!shown) return { shown: false };
  let preview: CorrectionPreviewView = { state: "loading" };
  if (query.data) preview = { state: "ready", preview: query.data };
  else if (query.isError) preview = { state: "error", onRetry: () => void query.refetch() };
  const canSave = canSaveCorrection(amount, query.data, reason) && !mutation.isPending;
  return {
    shown: true,
    preview,
    amount,
    amountInvalid: amount.trim() !== "" && correctionCents(amount) === null,
    reason,
    canSave,
    saving: mutation.isPending,
    failed,
    onAmount: (text) => {
      setAmount(text);
      setFailed(null);
    },
    onReason: (text) => {
      setReason(text);
      setFailed(null);
    },
    onSave: () => {
      const cents = correctionCents(amount);
      if (!canSave || cents === null) return;
      const trimmed = reason.trim();
      if (sent.current?.cents !== cents || sent.current.reason !== trimmed) {
        sent.current = { cents, reason: trimmed, key: crypto.randomUUID() };
      }
      mutation.mutate(sent.current);
    },
  };
}
