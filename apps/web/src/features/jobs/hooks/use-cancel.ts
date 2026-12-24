// Cancel job from the drawer (B227): the reason dialog, one cancelJob call per job at a time, then every
// ["jobs"] query reads again. Words and answer meanings come from cancel.ts. The reason stays in
// memory only while the dialog is open; it is never logged.
// A refusal acts only on the dialog it was sent from; one that worked closes any dialog of
// its job. A refusal after that one went is said on the job, or on the page (`late`, B587).
import { codeOf, type JobListItem } from "@jovi/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { cancelTheJob } from "../api";
import {
  type CancelChoice,
  type CancelFailure,
  cancelDoneBanner,
  cancelFailure,
  cancelReason,
  cancelSendable,
  cancelStart,
  lateCancel,
} from "../cancel";
import { jobTitle } from "../jobs";
import type { LateFailure } from "./use-late-failures";
import { type LateSend, useLateSaves } from "./use-late-saves";
import { useOnePerJob } from "./use-one-per-job";
import { useVisit } from "./use-visit";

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
  /** The open job's older cancel, refused after its dialog went. */
  notice: { title: string; body: string } | null;
  /** The same for other jobs: for the page's banners. */
  late: LateFailure[];
  onOpen: () => void;
  onClose: () => void;
  onChoice: (choice: CancelChoice) => void;
  onOther: (text: string) => void;
  onSend: () => void;
  onRetry: () => void;
}

type Send = LateSend & { reason: string; techName: string | null };
/** `visit`: the opening of the dialog it was sent from. */
type Sent = Send & { visit: number };

export function useCancel(
  businessId: string | null,
  job: Pick<JobListItem, "id" | "number" | "jobType" | "techName"> | null,
): CancelView {
  const client = useQueryClient();
  const jobId = job?.id ?? null;
  const [openFor, setOpenFor] = useState<string | null>(null);
  const [form, setForm] = useState(cancelStart);
  const [failure, setFailure] = useState<{ outcome: CancelFailure; send: Send } | null>(null);
  const [banner, setBanner] = useState<{ jobId: string; text: string; done: boolean } | null>(null);
  const open = openFor !== null && openFor === jobId && businessId !== null;

  const visit = useVisit(jobId);
  const older = useLateSaves<LateSend>(businessId, jobId, (send, code) =>
    lateCancel(send.jobTitle, code),
  );

  const clear = () => {
    setOpenFor(null);
    setForm(cancelStart());
    setFailure(null);
  };
  // Another job, or none, closes it, set during render: the same job opened again starts clean.
  if (openFor !== null && openFor !== jobId) clear();
  const close = () => {
    visit.next();
    clear();
  };
  const readAgain = () => void client.invalidateQueries({ queryKey: ["jobs"] });

  const calls = useOnePerJob();
  const cancel = useMutation({
    mutationFn: (send: Sent) => cancelTheJob(send.businessId, send.jobId, send.reason),
    onSettled: (_answer, _error, send) => calls.end(send.jobId),
    onSuccess: (answer, send) => {
      // A dialog opened again since asks about a job that is canceled now.
      if (older.isOpen(send.jobId)) close();
      const done = {
        jobId: send.jobId,
        text: cancelDoneBanner(answer.techNotified, send.techName),
        done: true,
      };
      // The open job keeps its own banner when another job's answer comes.
      setBanner((now) => (now && now.jobId !== send.jobId && older.isOpen(now.jobId) ? now : done));
      readAgain();
    },
    onError: (error, { visit: sentIn, ...send }) => {
      const code = codeOf(error);
      if (sentIn !== visit.now()) {
        older.fail(send, code);
        readAgain();
        return;
      }
      const outcome = cancelFailure(code);
      if (outcome.closes) {
        close();
        setBanner({ jobId: send.jobId, text: outcome.message, done: false });
      } else {
        setFailure({ outcome, send });
      }
      if (outcome.readAgain) readAgain();
    },
  });

  const fire = (send: Send) => {
    if (!calls.start(send.jobId)) return;
    setFailure(null);
    older.forget();
    cancel.mutate({ ...send, visit: visit.now() });
  };

  return {
    open,
    choice: form.choice,
    other: form.other,
    sendable: cancelSendable(form.choice, form.other),
    sending: calls.isWaiting(jobId),
    failure: open ? (failure?.outcome ?? null) : null,
    banner: banner !== null && banner.jobId === jobId ? banner : null,
    notice: older.notice,
    late: older.late,
    onOpen: () => {
      if (jobId === null) return;
      close();
      setBanner(null);
      setOpenFor(jobId);
    },
    onClose: close,
    onChoice: (choice) => setForm((now) => ({ ...now, choice })),
    onOther: (other) => setForm((now) => ({ ...now, other })),
    onSend: () => {
      if (businessId === null || job === null) return;
      if (!cancelSendable(form.choice, form.other)) return;
      fire({
        businessId,
        jobId: job.id,
        jobTitle: jobTitle(job),
        reason: cancelReason(form.choice, form.other),
        techName: job.techName,
      });
    },
    onRetry: () => {
      if (failure !== null) fire(failure.send);
    },
  };
}
