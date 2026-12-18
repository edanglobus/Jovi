// Cancel job from the drawer (B227): the reason dialog, one cancelJob call at a time, then every
// ["jobs"] query reads again. Words and answer meanings come from cancel.ts. The reason stays in
// memory only while the dialog is open; it is never logged.
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { codeOf } from "../../../api-failure";
import { cancelTheJob } from "../api";
import {
  type CancelChoice,
  type CancelFailure,
  cancelDoneBanner,
  cancelFailure,
  cancelReason,
  cancelSendable,
  cancelStart,
} from "../cancel";

export interface CancelView {
  /** The dialog is up for the open job. */
  open: boolean;
  choice: CancelChoice;
  other: string;
  sendable: boolean;
  sending: boolean;
  /** A failure the dialog shows. */
  failure: CancelFailure | null;
  /** The drawer's banner after the dialog closed: canceled, or no longer available. */
  banner: { text: string; done: boolean } | null;
  onOpen: () => void;
  onClose: () => void;
  onChoice: (choice: CancelChoice) => void;
  onOther: (text: string) => void;
  onSend: () => void;
  onRetry: () => void;
}

type Send = { businessId: string; jobId: string; reason: string; techName: string | null };

export function useCancel(
  businessId: string | null,
  jobId: string | null,
  techName: string | null,
): CancelView {
  const client = useQueryClient();
  const [openFor, setOpenFor] = useState<string | null>(null);
  const [form, setForm] = useState(cancelStart);
  const [failure, setFailure] = useState<{ outcome: CancelFailure; send: Send } | null>(null);
  const [banner, setBanner] = useState<{ jobId: string; text: string; done: boolean } | null>(null);
  const open = openFor !== null && openFor === jobId && businessId !== null;

  const close = () => {
    setOpenFor(null);
    setForm(cancelStart());
    setFailure(null);
  };

  // Set at once, before React shows the call as pending: two quick presses send one call.
  const inFlight = useRef(false);
  const cancel = useMutation({
    mutationFn: (send: Send) => cancelTheJob(send.businessId, send.jobId, send.reason),
    onSettled: () => {
      inFlight.current = false;
    },
    onSuccess: (answer, send) => {
      close();
      setBanner({
        jobId: send.jobId,
        text: cancelDoneBanner(answer.techNotified, send.techName),
        done: true,
      });
      void client.invalidateQueries({ queryKey: ["jobs"] });
    },
    onError: (error, send) => {
      const outcome = cancelFailure(codeOf(error));
      if (outcome.closes) {
        close();
        setBanner({ jobId: send.jobId, text: outcome.message, done: false });
      } else {
        setFailure({ outcome, send });
      }
      if (outcome.readAgain) void client.invalidateQueries({ queryKey: ["jobs"] });
    },
  });

  const fire = (send: Send) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setFailure(null);
    cancel.mutate(send);
  };

  return {
    open,
    choice: form.choice,
    other: form.other,
    sendable: cancelSendable(form.choice, form.other),
    sending: cancel.isPending,
    failure: open ? (failure?.outcome ?? null) : null,
    banner: banner !== null && banner.jobId === jobId ? banner : null,
    onOpen: () => {
      if (jobId === null) return;
      cancel.reset();
      close();
      setBanner(null);
      setOpenFor(jobId);
    },
    onClose: close,
    onChoice: (choice) => setForm((now) => ({ ...now, choice })),
    onOther: (other) => setForm((now) => ({ ...now, other })),
    onSend: () => {
      if (businessId === null || jobId === null) return;
      if (!cancelSendable(form.choice, form.other)) return;
      fire({ businessId, jobId, reason: cancelReason(form.choice, form.other), techName });
    },
    onRetry: () => {
      if (failure !== null) fire(failure.send);
    },
  };
}
