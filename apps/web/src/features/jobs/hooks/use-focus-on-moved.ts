// A job that got a tech or its next step moves to another group, and the button that was pressed goes with
// the old row. The keyboard goes on from the job, not from the top of the page (Today B904, Jobs B910).
import { useEffect, useRef } from "react";

export const jobRowId = (jobId: string) => `job-row-${jobId}`;

/** `list`: what the rows are drawn from. */
export function useFocusOnMoved(list: unknown) {
  const jobId = useRef<string | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new list is what moves a row
  useEffect(() => {
    // Someone who went on to something else is left there.
    if (jobId.current === null || document.activeElement !== document.body) return;
    document
      .getElementById(jobRowId(jobId.current))
      ?.querySelector<HTMLElement>('button:not([role="checkbox"])')
      ?.focus();
    jobId.current = null;
  }, [list]);
  return (id: string) => {
    jobId.current = id;
  };
}
