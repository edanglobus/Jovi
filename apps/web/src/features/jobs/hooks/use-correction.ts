// The open job's correction (B240): the preview (saved money, then the split for the typed
// amount and the picked percent (B260), asked 250 ms after the last change), the typed amount,
// the reason (B259) and Save. One Idempotency-Key per amount, percent and reason, so Try again
// never corrects twice. A save reads the jobs and the money it changed again (../read-again.ts),
// also when its answer was lost; one that failed after its form went is kept in `late` for the page
// (B469). Below the parts cost the API asks first (B267): the popup's Save anyway resends the same key with the flag.
import {
  type CorrectionPreview,
  cleanLines,
  codeOf,
  isGoneCode,
  type JobListItem,
  taxRateOfText,
  taxRateText,
} from "@jovi/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { stepPercent, useSettled, useUnlessRefused } from "../../ui";
import { readCorrectionPreview, saveCorrection } from "../api";
import { mayHaveSaved } from "../close";
import {
  correctionCents,
  correctionErrorText,
  correctionToSave,
  didSave,
  missingForCorrection,
  showsCorrection,
} from "../correction";
import { jobTitle } from "../jobs";
import { needsPartsConfirm, partsConfirmText } from "../parts-confirm";
import { readMoneyAgain } from "../read-again";
import { useLateCorrections } from "./use-late-corrections";
import type { LateFailure } from "./use-late-failures";

export type CorrectionPreviewView =
  | { state: "loading" }
  | { state: "error"; onRetry: () => void }
  | { state: "ready"; preview: CorrectionPreview };

/** Saves that failed after the panel closed or moved on: for the page (B469). */
type Late = { late: LateFailure[] };

export type CorrectionView = Late & CorrectionForm;

type CorrectionForm =
  | { shown: false }
  | {
      shown: true;
      /** The form is open in the panel, in place of the job (B374). */
      open: boolean;
      onOpen: () => void;
      /** Back or Cancel: drops what was typed and sends nothing; off while a save is on its way. */
      onBack: () => void;
      preview: CorrectionPreviewView;
      amount: string;
      amountInvalid: boolean;
      /** The Tax field: what is typed, else the saved rate (B719). */
      tax: string;
      taxInvalid: boolean;
      reason: string;
      /** The picked tech percent while the stepper is open, else null (B260). */
      percent: number | null;
      canSave: boolean;
      missing: "change" | "reason" | null;
      saving: boolean;
      failed: string | null;
      /** An older try of this job that failed after its form went, while no form is open. */
      notice: { title: string; body: string } | null;
      onAmount: (text: string) => void;
      onTax: (text: string) => void;
      onReason: (text: string) => void;
      onChangePercent: () => void;
      onStepPercent: (delta: number) => void;
      onSave: () => void;
      /** The "Are you sure?" numbers line after a save below the parts cost ("" with no
       * preview), else null: the popup is closed (B267). */
      partsConfirm: string | null;
      onConfirmParts: () => void;
      onCancelParts: () => void;
    };

/** `confirmed`: sent with `confirmPartsAboveAmount`, kept for Try again with the same key. */
type Save = {
  businessId: string;
  jobId: string;
  jobTitle: string;
  visit: number;
  cents: number;
  techPercent: number | null;
  taxBasisPoints: number | null;
  reason: string;
  key: string;
  confirmed: boolean;
};

/** Closed (null), or the numbers line; no preview (loading or failed) still asks, without the
 * numbers (""), so Save never does nothing. */
const partsConfirmLine = (
  cents: number | null,
  preview: CorrectionPreview | undefined,
): string | null => {
  if (cents === null) return null;
  return preview ? partsConfirmText(preview.partsCents, cents) : "";
};

function previewView(
  preview: CorrectionPreview | undefined,
  query: { isError: boolean; refetch: () => unknown },
): CorrectionPreviewView {
  if (preview) return { state: "ready", preview };
  if (query.isError) return { state: "error", onRetry: () => void query.refetch() };
  return { state: "loading" };
}

/** The Tax field: what is typed, else the saved rate. */
const taxField = (typed: string | null, preview: CorrectionPreview | undefined) => ({
  tax: typed ?? taxRateText(preview?.now.taxBasisPoints),
  taxInvalid: typed !== null && taxRateOfText(typed) === undefined,
});

/** The rate the preview asks with; null, also for text that is no rate (yet): the saved one. */
function askedRate(typed: string | null): number | null {
  const rate = typed === null ? undefined : taxRateOfText(typed);
  return rate === undefined ? null : (rate ?? 0);
}

export function useCorrection(
  businessId: string | null,
  job: JobListItem | undefined,
  actions: readonly string[],
): CorrectionView {
  const queryClient = useQueryClient();
  const shown = businessId !== null && job !== undefined && showsCorrection(job, actions);
  const jobId = job?.id ?? null;
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  // null: not touched, the saved rate shows.
  const [tax, setTax] = useState<string | null>(null);
  const [percent, setPercent] = useState<number | null>(null);
  // `lost`: what was sent, when it may have saved without an answer.
  const [failed, setFailed] = useState<{ text: string; lost: Save | null } | null>(null);
  const older = useLateCorrections(businessId, jobId);
  // The refused amount's cents while the parts popup is open.
  const [confirmCents, setConfirmCents] = useState<number | null>(null);
  // The key of the last save and what it sent: the same amount, percent and reason reuse it.
  const sent = useRef<Save | null>(null);
  // Another job starts clean, set during render so its drawer never shows A's amount.
  const [shownJob, setShownJob] = useState(jobId);
  const clear = () => {
    setOpen(false);
    setAmount("");
    setReason("");
    setTax(null);
    setPercent(null);
    setFailed(null);
    older.forget();
    setConfirmCents(null);
    sent.current = null;
  };
  if (shownJob !== jobId) {
    setShownJob(jobId);
    clear();
  }
  const settled = useSettled(correctionCents(amount));
  // A cleared or broken amount asks for no split at once, so no stale split shows.
  const asked = correctionCents(amount) === null ? null : settled;
  const settledPercent = useSettled(percent);
  const [savedPercent, setSavedPercent] = useState<number | null>(null);
  // The saved percent asks for no split: the preview's `after` stays the amount's alone.
  const askedPercent = percent === null || settledPercent === savedPercent ? null : settledPercent;

  const askedTax = useSettled(askedRate(tax));

  const query = useQuery({
    queryKey: ["jobs", "correction", businessId, jobId, asked, askedPercent, askedTax],
    queryFn: () =>
      readCorrectionPreview(businessId as string, jobId as string, asked, askedPercent, askedTax),
    enabled: shown,
    staleTime: 0,
    gcTime: 0,
    // The saved money stays on screen while the next split loads, never another job's.
    placeholderData: (previous, previousQuery) =>
      previousQuery?.queryKey[3] === jobId ? previous : undefined,
  });

  const preview = useUnlessRefused(query, `${businessId} ${jobId}`);
  // Kept while there is no answer: another percent is another question.
  const saved = preview?.techPercent ?? savedPercent;
  if (saved !== savedPercent) setSavedPercent(saved);
  if (failed?.lost && didSave(failed.lost, preview)) clear();

  const mutation = useMutation({
    mutationFn: (save: Save) =>
      saveCorrection(
        save.businessId,
        save.jobId,
        save.cents,
        save.reason,
        save.key,
        save.techPercent,
        save.confirmed,
        save.taxBasisPoints,
      ),
    onSuccess: (_answer, save) => {
      if (older.isHere(save)) clear();
      void readMoneyAgain(queryClient, save.businessId);
    },
    onError: (error, save) => {
      const code = codeOf(error);
      const mayHave = mayHaveSaved(code);
      if (mayHave || isGoneCode(code)) void readMoneyAgain(queryClient, save.businessId);
      if (!older.isHere(save)) {
        older.fail(save, code);
        return;
      }
      if (needsPartsConfirm(code) && !save.confirmed) {
        setConfirmCents(save.cents);
        return;
      }
      setConfirmCents(null);
      setFailed({ text: correctionErrorText(code), lost: mayHave ? save : null });
    },
  });

  if (!shown) return { shown: false, late: older.late };
  const saving = mutation.isPending && mutation.variables.jobId === jobId;
  const toSave = correctionToSave(amount, percent, preview, reason, tax);
  const canSave = toSave !== null && !mutation.isPending;
  const change = () => {
    setFailed(null);
    older.forget();
  };
  return {
    shown: true,
    late: older.late,
    open,
    onOpen: () => setOpen(true),
    onBack: () => {
      if (!saving) clear();
    },
    preview: previewView(preview, query),
    amount,
    amountInvalid: amount.trim() !== "" && correctionCents(amount) === null,
    ...taxField(tax, preview),
    reason,
    percent,
    canSave,
    missing: missingForCorrection(amount, percent, preview, reason, tax),
    saving,
    failed: failed?.text ?? older.line,
    notice: older.notice,
    onAmount: (text) => {
      setAmount(text);
      change();
    },
    onTax: (text) => {
      setTax(text);
      change();
    },
    onReason: (text) => {
      setReason(text);
      change();
    },
    onChangePercent: () => {
      if (preview) setPercent(preview.techPercent);
    },
    onStepPercent: (delta) => {
      setPercent((now) => (now === null ? now : stepPercent(now, delta)));
      change();
    },
    onSave: () => {
      if (!canSave || toSave === null) return;
      older.forget();
      const clean = cleanLines(reason);
      const last = sent.current;
      if (
        last?.cents !== toSave.cents ||
        last.techPercent !== toSave.techPercent ||
        last.taxBasisPoints !== toSave.taxBasisPoints ||
        last.reason !== clean
      ) {
        sent.current = {
          ...toSave,
          businessId: businessId as string,
          jobId: jobId as string,
          jobTitle: jobTitle(job),
          visit: older.visitNow(),
          reason: clean,
          key: crypto.randomUUID(),
          confirmed: false,
        };
      }
      mutation.mutate(sent.current as Save);
    },
    partsConfirm: partsConfirmLine(confirmCents, preview),
    onConfirmParts: () => {
      const last = sent.current;
      if (last === null || mutation.isPending) return;
      // The refused try freed its key (B78), so the same key corrects once.
      sent.current = { ...last, confirmed: true };
      mutation.mutate(sent.current);
    },
    onCancelParts: () => setConfirmCents(null),
  };
}
