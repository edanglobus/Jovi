// Cancels the chosen jobs of the list with one reason (B927): the same call as one job's Cancel, once for each, so each
// has its own answer, history and message to its tech. The page holds it: the list reads again while the question is up.
import { useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { cancelTheJob } from "../api";
import { type CancelChoice, cancelReason, cancelSendable, cancelStart } from "../cancel";

/** At a time, so a long list does not hold back the rest of the page. */
const TOGETHER = 5;

export interface JobToCancel {
  id: string;
  title: string;
}

export type CancelJobsView = ReturnType<typeof useCancelJobs>;

export function useCancelJobs(businessId: string | null, onCanceled: (count: number) => void) {
  const client = useQueryClient();
  const [form, setForm] = useState(cancelStart);
  const [isOpen, setIsOpen] = useState(false);
  /** The jobs as they were when it was asked, then those that didn't go through. */
  const [jobs, setJobs] = useState<readonly JobToCancel[]>([]);
  const [hasFailed, setHasFailed] = useState(false);
  /** Those of the last answer that are canceled now. */
  const [canceled, setCanceled] = useState<ReadonlySet<string>>(new Set());
  const [sending, setSending] = useState(false);
  const inFlight = useRef(false);
  const isDone = useRef(false);
  const opener = useRef<Element | null>(null);
  // The jobs may not show any more (403, 404): neither may a question about them.
  if (isOpen && businessId === null) setIsOpen(false);

  const send = async () => {
    if (businessId === null || inFlight.current) return;
    if (!cancelSendable(form.choice, form.other)) return;
    inFlight.current = true;
    setSending(true);
    setHasFailed(false);
    const reason = cancelReason(form.choice, form.other);
    const failed: JobToCancel[] = [];
    for (let from = 0; from < jobs.length; from += TOGETHER) {
      const some = jobs.slice(from, from + TOGETHER);
      const answers = await Promise.allSettled(
        some.map(({ id }) => cancelTheJob(businessId, id, reason)),
      );
      failed.push(...some.filter((_, index) => answers[index]?.status === "rejected"));
    }
    inFlight.current = false;
    isDone.current = failed.length === 0;
    setSending(false);
    setCanceled(new Set(jobs.filter((one) => !failed.includes(one)).map(({ id }) => id)));
    if (failed.length === 0) setIsOpen(false);
    else {
      setJobs(failed);
      setHasFailed(true);
    }
    if (failed.length < jobs.length) onCanceled(jobs.length - failed.length);
    void client.invalidateQueries({ queryKey: ["jobs"] });
    void client.invalidateQueries({ queryKey: ["dashboard"] });
  };

  return {
    isOpen,
    jobs,
    sending,
    hasFailed,
    canceled,
    /** What opened the question is still there after it. */
    canReturn: () => !isDone.current && opener.current?.isConnected === true,
    choice: form.choice,
    other: form.other,
    sendable: cancelSendable(form.choice, form.other),
    onOpen: (chosen: readonly JobToCancel[]) => {
      isDone.current = false;
      opener.current = document.activeElement;
      setForm(cancelStart());
      setHasFailed(false);
      setJobs(chosen);
      setIsOpen(true);
    },
    /** Not while it is sent: the answer has nowhere else to be. */
    onClose: () => {
      if (!inFlight.current) setIsOpen(false);
    },
    onChoice: (choice: CancelChoice) => setForm((now) => ({ ...now, choice })),
    onOther: (other: string) => setForm((now) => ({ ...now, other })),
    onSend: () => void send(),
  };
}
