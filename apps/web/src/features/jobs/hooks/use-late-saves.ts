// A form's save whose answer comes after the form went (B469 corrections, B550 edits, B587 cancels and
// Resends): its panel closed, moved to another job, or the same job was opened again. A failure is said on the page, or in the
// panel when its job is open.
import { useEffect, useRef, useState } from "react";
import { type LateFailure, useLateFailures } from "./use-late-failures";

/** Kept with the call: the job may leave the page before its answer. */
export type LateSend = { businessId: string; jobId: string; jobTitle: string };

type Words = { title: string; reason: string };

/** `wordsOf`: what a failed save says, naming its job. */
export function useLateSaves<S extends LateSend>(
  businessId: string | null,
  jobId: string | null,
  wordsOf: (send: S, code: string | null) => Words,
) {
  const { late, add, drop } = useLateFailures<S>(businessId, jobId);
  const [earlier, setEarlier] = useState<(Words & { code: string | null }) | null>(null);
  // Set during render, so another job's panel never shows it.
  const [shownJob, setShownJob] = useState(jobId);
  if (shownJob !== jobId) {
    setShownJob(jobId);
    setEarlier(null);
  }
  const openJob = useRef(jobId);
  useEffect(() => {
    openJob.current = jobId;
  }, [jobId]);
  /** That job is the open one now, whichever opening the call was sent from. */
  const isOpen = (id: string) => openJob.current === id;
  return {
    isOpen,
    fail: (send: S, code: string | null) => {
      if (isOpen(send.jobId)) setEarlier({ ...wordsOf(send, code), code });
      else add({ code, send });
    },
    forget: () => setEarlier(null),
    /** The open job's older try, for its panel. */
    notice: earlier && { title: earlier.title, body: earlier.reason },
    /** Why it failed, for a form that says only some of them. */
    failedWith: earlier && { code: earlier.code },
    /** The same in one line, for its form. */
    line: earlier && `${earlier.title}. ${earlier.reason}`,
    /** For the page's banners. */
    late: late.map(
      ({ code, send }): LateFailure => ({
        jobId: send.jobId,
        ...wordsOf(send, code),
        onClose: () => drop(send.jobId),
      }),
    ),
  };
}
