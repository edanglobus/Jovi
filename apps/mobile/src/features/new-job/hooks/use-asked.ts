// The job of New job that is asked around (B1035), until the person leaves its page.
import { useCallback, useState } from "react";
import { sentToast } from "../sent-toast";

/** The job that waits for the first yes (B1035): it stays on the page until the person leaves it. */
export interface AskedJob {
  jobId: string;
  techIds: readonly string[];
  count: number;
  /** The only one who was picked, for the toast. */
  name: string | null;
}

const withSent = (old: AskedJob | null, sent: AskedJob): AskedJob =>
  old
    ? {
        ...old,
        techIds: [...new Set([...old.techIds, ...sent.techIds])],
        count: new Set([...old.techIds, ...sent.techIds]).size,
        name: null,
      }
    : sent;

export function useAsked(businessId: string, onLeave: () => void) {
  const [asked, setAsked] = useState<AskedJob | null>(null);
  /** "I'll take it" while others are asked: what is said next names the person. */
  const [isTaking, setTaking] = useState(false);
  return {
    asked,
    addAsked: useCallback((sent: AskedJob) => setAsked((old) => withSent(old, sent)), []),
    isTaking,
    setTaking,
    /** Today has the job, and the toast its Undo. */
    leaveAsked: (isWaiting: boolean) => {
      if (asked && isWaiting) {
        sentToast.show(asked.count, { jobId: asked.jobId, businessId, name: asked.name });
      }
      onLeave();
    },
  };
}
