// Corrections whose answer comes after their form went (B469): the panel closed, moved to another job,
// or the same job was opened again. A failure is said on the page, or in the panel when its job is open.
import { useEffect, useRef, useState } from "react";
import { lateCorrection } from "../correction";
import { useLateFailures } from "./use-late-failures";

type Sent = {
  businessId: string;
  jobId: string;
  /** Kept with the call: the job may leave the page before its answer. */
  jobTitle: string;
  /** The opening of the panel it was sent from: the same job opened again is another form. */
  visit: number;
};

export function useLateCorrections(businessId: string | null, jobId: string | null) {
  const { late, add, drop } = useLateFailures<Sent>(businessId, jobId);
  const [earlier, setEarlier] = useState<ReturnType<typeof lateCorrection> | null>(null);
  const visit = useRef(0);
  const openJob = useRef(jobId);
  useEffect(() => {
    openJob.current = jobId;
    visit.current += 1;
  }, [jobId]);
  return {
    visitNow: () => visit.current,
    isHere: (sent: Sent) => sent.visit === visit.current,
    fail: (sent: Sent, code: string | null) => {
      if (openJob.current === sent.jobId) setEarlier(lateCorrection(sent.jobTitle, code));
      else add({ code, send: sent });
    },
    forget: () => setEarlier(null),
    /** The open job's older try, for its panel. */
    notice: earlier && { title: earlier.title, body: earlier.reason },
    /** The same in one line, for its form. */
    line: earlier && `${earlier.title}. ${earlier.reason}`,
    /** For the page's banners. */
    late: late.map(({ code, send }) => ({
      jobId: send.jobId,
      ...lateCorrection(send.jobTitle, code),
      onClose: () => drop(send.jobId),
    })),
  };
}
