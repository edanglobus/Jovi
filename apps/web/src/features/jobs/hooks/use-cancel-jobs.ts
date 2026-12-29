// Cancels the chosen jobs of the list with one reason (B927): the same call as one job's Cancel, once for each, so each
// has its own answer, history and message to its tech.
import { useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { cancelTheJob } from "../api";
import { type CancelChoice, cancelReason, cancelSendable, cancelStart } from "../cancel";

/** At a time, so a long list does not hold back the rest of the page. */
const TOGETHER = 5;

export type CancelJobsView = ReturnType<typeof useCancelJobs>;

export function useCancelJobs(
  businessId: string,
  /** The ones that didn't go through; none when all did. */
  onAnswered: (failedIds: string[], canceled: number) => void,
) {
  const client = useQueryClient();
  const [form, setForm] = useState(cancelStart);
  const [isOpen, setIsOpen] = useState(false);
  const [hasFailed, setHasFailed] = useState(false);
  const [sending, setSending] = useState(false);
  const inFlight = useRef(false);

  const send = async (jobIds: readonly string[]) => {
    if (inFlight.current || !cancelSendable(form.choice, form.other)) return;
    inFlight.current = true;
    setSending(true);
    setHasFailed(false);
    const reason = cancelReason(form.choice, form.other);
    const failed: string[] = [];
    for (let from = 0; from < jobIds.length; from += TOGETHER) {
      const some = jobIds.slice(from, from + TOGETHER);
      const answers = await Promise.allSettled(
        some.map((jobId) => cancelTheJob(businessId, jobId, reason)),
      );
      failed.push(...some.filter((_, index) => answers[index]?.status === "rejected"));
    }
    inFlight.current = false;
    setSending(false);
    setHasFailed(failed.length > 0);
    if (failed.length === 0) setIsOpen(false);
    onAnswered(failed, jobIds.length - failed.length);
    void client.invalidateQueries({ queryKey: ["jobs"] });
    void client.invalidateQueries({ queryKey: ["dashboard"] });
  };

  return {
    isOpen,
    sending,
    hasFailed,
    choice: form.choice,
    other: form.other,
    sendable: cancelSendable(form.choice, form.other),
    onOpen: () => {
      setForm(cancelStart());
      setHasFailed(false);
      setIsOpen(true);
    },
    /** Not while it is sent: the answer has nowhere else to be. */
    onClose: () => {
      if (!inFlight.current) setIsOpen(false);
    },
    onChoice: (choice: CancelChoice) => setForm((now) => ({ ...now, choice })),
    onOther: (other: string) => setForm((now) => ({ ...now, other })),
    onSend: send,
  };
}
