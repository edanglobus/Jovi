// Takes a note for next time away (B866), after a check; then the job reads again.
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { removeNote } from "../api";
import { jobDetailKey } from "./use-job-detail";

export function useRemoveNote(businessId: string, jobId: string, noteId: string) {
  const client = useQueryClient();
  const [isAsking, setAsking] = useState(false);
  const remove = useMutation({
    mutationFn: () => removeNote(businessId, noteId),
    onSuccess: () => {
      setAsking(false);
      void client.invalidateQueries({ queryKey: jobDetailKey(businessId, jobId) });
    },
  });
  return {
    isAsking,
    isRemoving: remove.isPending,
    isRemoved: remove.isSuccess,
    hasFailed: remove.isError,
    onAsk: () => {
      remove.reset();
      setAsking(true);
    },
    onKeep: () => setAsking(false),
    onRemove: () => remove.mutate(),
  };
}
