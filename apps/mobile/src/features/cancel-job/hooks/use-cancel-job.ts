// The owner cancels a job (B220): one cancelFlow per open reason sheet, the jobs read again after an
// answer. Rules live in ../cancel.ts. Not a TanStack mutation on purpose: its
// cache keeps the variables (the reason) after the sheet closes, and the reason is personal.
// Spec: agent-os/specs/2026-12-15-1805-cancel-taken-job-app
import { useRef, useState } from "react";
import { api } from "../../auth";
import { type CancelChoice, type CancelJob, type CancelOutcome, cancelFlow } from "../cancel";

/** What the reason sheet shows instead of its form: done, refused, offline or failed. */
export type CancelCard = Extract<CancelOutcome, { text: string }>;

/** `reread`: the lists that show the job. */
export function useCancelJob(businessId: string, reread: () => Promise<unknown>) {
  const flow = useRef<ReturnType<typeof cancelFlow> | null>(null);
  const [job, setJob] = useState<CancelJob | null>(null);
  const [sending, setSending] = useState(false);
  const [card, setCard] = useState<CancelCard | null>(null);
  const [line, setLine] = useState<string | null>(null);

  const close = () => {
    flow.current = null;
    setJob(null);
    setCard(null);
  };

  const show = (outcome: CancelOutcome) => {
    if (outcome.kind === "busy") return;
    if (outcome.kind === "closed" || outcome.kind === "kept") return close();
    if (outcome.closes) {
      setLine(outcome.line);
      return close();
    }
    setCard(outcome);
  };

  const run = async (step: (open: ReturnType<typeof cancelFlow>) => Promise<CancelOutcome>) => {
    const open = flow.current;
    if (!open) return;
    setSending(true);
    try {
      const outcome = await step(open);
      // The sheet closed meanwhile: its answer has nothing to show.
      if (flow.current === open) show(outcome);
    } finally {
      setSending(false);
    }
  };

  return {
    /** The job whose reason sheet is open. */
    job,
    sending,
    card,
    /** "Job canceled. …" under the board after the sheet closes. */
    line,
    open: (picked: CancelJob) => {
      flow.current = cancelFlow({
        businessId,
        job: picked,
        call: (route, input) => api.call(route, input),
        reread,
      });
      setLine(null);
      setCard(null);
      setJob(picked);
    },
    send: (choice: CancelChoice, note: string) => run((open) => open.send(choice, note)),
    again: () => run((open) => open.again()),
    keep: () => {
      const open = flow.current;
      if (open?.keep().kind === "busy") return;
      close();
    },
  };
}

export type CancelView = ReturnType<typeof useCancelJob>;
