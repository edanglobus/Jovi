// Takes a note for next time away (B866). Gone already counts as removed.
import { removeNextTimeNote } from "@jovi/shared";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { api, valueOrThrow } from "../../auth";

export function useRemoveNote(businessId: string, noteId: string, onRemoved: () => void) {
  const [isAsking, setAsking] = useState(false);
  const remove = useMutation({
    mutationFn: async () => {
      const result = await api.call(removeNextTimeNote, {
        params: { noteId },
        query: { businessId },
      });
      if (!result.ok && result.error.code !== "not_found") valueOrThrow(result);
    },
    onSuccess: () => {
      setAsking(false);
      onRemoved();
    },
  });
  return {
    /** At once: the page's own read, or a saved copy of it, may still have the note. */
    isRemoved: remove.isSuccess,
    isAsking,
    hasFailed: remove.isError,
    isRemoving: remove.isPending,
    onAsk: () => {
      remove.reset();
      setAsking(true);
    },
    onKeep: () => {
      if (!remove.isPending) setAsking(false);
    },
    onRemove: () => remove.mutate(),
  };
}
