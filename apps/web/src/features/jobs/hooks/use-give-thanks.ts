// Sends "Nice work", or own words, to the tech of a done job (B867). The same one twice is one thanks, so a
// press after a lost answer is safe.
import { thanksChanged } from "@jovi/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { thankTech } from "../api";
import { jobDetailKey } from "./use-job-detail";

export function useGiveThanks(businessId: string, jobId: string) {
  const client = useQueryClient();
  const [isWriting, setWriting] = useState(false);
  const [words, setWords] = useState("");
  const readAgain = () => client.invalidateQueries({ queryKey: jobDetailKey(businessId, jobId) });
  const give = useMutation({
    mutationFn: async (text: string | null) => {
      await thankTech(businessId, jobId, text);
      return { text, at: new Date().toISOString() };
    },
    onSuccess: () => void readAgain(),
    onError: (error) => {
      if (thanksChanged(error)) void readAgain();
    },
  });
  return {
    /** What just went, until the job's own read has it. */
    sent: give.data ?? null,
    isWriting,
    words,
    canSend: words.trim() !== "" && !give.isPending,
    isSending: give.isPending,
    hasFailed: give.isError && !thanksChanged(give.error),
    onWords: setWords,
    onWrite: () => setWriting(true),
    onBack: () => {
      give.reset();
      setWriting(false);
    },
    onNiceWork: () => give.mutate(null),
    onSend: () => give.mutate(words.trim()),
  };
}
