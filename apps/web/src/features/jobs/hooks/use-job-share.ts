// The open job's tech share (B296): one preview read per open drawer (under ["jobs"], so every
// jobs reload asks it again), the change card's pick and Save share. A save, or a closed or gone
// job, reads every jobs query again. The words and rules live in ../share.ts.
import {
  codeOf,
  isOwners,
  type JobPercentPreview,
  type JobStatus,
  mayBeOwners,
} from "@jovi/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { percentBody, type ShareChoice, stepPercent } from "../../ui";
import { readJobShare, readJobTeam, saveJobShare } from "../api";
import { customChoice, shareChanged, shareFailure, showsShare, startChoice } from "../share";

export type ShareRowView =
  | { state: "loading" }
  | { state: "error"; onRetry: () => void }
  /** An owner has the job (B690): no percent and nothing to change. */
  | { state: "noSplit" }
  | { state: "ready"; percent: number; preview: JobPercentPreview };

export type ShareChangeView = {
  choice: ShareChoice;
  followPercent: number;
  canSave: boolean;
  saving: boolean;
  /** A failed save's short reason; the pick stays. */
  failed: string | null;
  onPickDefault: () => void;
  onPickCustom: () => void;
  onStep: (delta: number) => void;
  onSave: () => void;
  onCancel: () => void;
};

export type ShareView = {
  /** null: no Money card (a closed job, or no `team.manage`). */
  row: ShareRowView | null;
  /** The change card while Change is open, else null. */
  change: ShareChangeView | null;
  /** After a save that found the job closed or gone. */
  outcome: string | null;
  onChange: () => void;
};

function rowOf(
  data: JobPercentPreview | undefined,
  isError: boolean,
  onRetry: () => void,
): ShareRowView {
  if (data) return { state: "ready", percent: data.percent, preview: data };
  return isError ? { state: "error", onRetry } : { state: "loading" };
}

export function useJobShare(
  businessId: string | null,
  jobId: string | null,
  status: JobStatus | undefined,
  actions: readonly string[],
  /** Who has the job now; null: no one. */
  techId: string | null,
): ShareView {
  const queryClient = useQueryClient();
  const shown =
    businessId !== null && jobId !== null && status !== undefined && showsShare(status, actions);
  const [choice, setChoice] = useState<ShareChoice | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<string | null>(null);
  // Another row or a closed drawer drops the pick, set during render so B never shows A's.
  const [shownJob, setShownJob] = useState(jobId);
  if (shownJob !== jobId) {
    setShownJob(jobId);
    setChoice(null);
    setFailed(null);
    setOutcome(null);
  }
  const query = useQuery({
    queryKey: ["jobs", "share", businessId, jobId],
    queryFn: () => readJobShare(businessId as string, jobId as string),
    enabled: shown,
    staleTime: 0,
    gcTime: 0,
  });
  const preview = query.data;
  const asksTeam = shown && mayBeOwners(preview, techId);
  const team = useQuery({
    queryKey: ["jobs", "share-team", businessId],
    queryFn: () => readJobTeam(businessId as string),
    enabled: asksTeam,
    staleTime: 0,
    gcTime: 0,
  });
  const noSplit = asksTeam && isOwners(team.data ?? [], techId);
  // The open change card goes with the split, so it doesn't come back with the next tech.
  if (noSplit && choice !== null) {
    setChoice(null);
    setFailed(null);
  }
  const readAgain = () => void queryClient.invalidateQueries({ queryKey: ["jobs"] });
  const close = () => {
    setChoice(null);
    setFailed(null);
  };
  const mutation = useMutation({
    mutationFn: (jobPercent: number | null) =>
      saveJobShare(businessId as string, jobId as string, jobPercent),
    onSuccess: () => {
      close();
      readAgain();
    },
    onError: (error) => {
      const failure = shareFailure(codeOf(error));
      if (!failure.ends) {
        setFailed(failure.text);
        return;
      }
      close();
      setOutcome(failure.text);
      readAgain();
    },
  });

  const pick = (next: ShareChoice) => {
    setChoice(next);
    setFailed(null);
  };
  const canSave =
    choice !== null &&
    preview !== undefined &&
    shareChanged(preview, choice) &&
    !mutation.isPending;
  const change: ShareChangeView | null =
    shown && !noSplit && choice !== null && preview
      ? {
          choice,
          followPercent: preview.followPercent,
          canSave,
          saving: mutation.isPending,
          failed,
          onPickDefault: () => pick({ kind: "default" }),
          onPickCustom: () => {
            if (choice.kind === "default") pick(customChoice(preview));
          },
          onStep: (delta) => {
            if (choice.kind === "custom") {
              pick({ kind: "custom", percent: stepPercent(choice.percent, delta) });
            }
          },
          onSave: () => {
            if (canSave) mutation.mutate(percentBody(choice));
          },
          onCancel: close,
        }
      : null;
  const shareRow = (): ShareRowView => {
    if (noSplit) return { state: "noSplit" };
    // A 0% waits for the team; a team that can't be read shows it as any other.
    if (asksTeam && team.isPending) return { state: "loading" };
    return rowOf(preview, query.isError, () => void query.refetch());
  };
  return {
    row: shown ? shareRow() : null,
    change,
    outcome,
    onChange: () => {
      if (preview) pick(startChoice(preview));
    },
  };
}
