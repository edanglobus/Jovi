// A job that got a tech or its next step moves to another group, and the button that was pressed goes with
// the old row. The keyboard goes on from the job, not from the top of the page (Today B904, Jobs B910).
import { useEffect, useRef } from "react";

export const jobRowId = (jobId: string) => `job-row-${jobId}`;

/** The customer's name, the line's way in: not its box and not its three dots, which stand before it. */
export const nameButton = (line: Element) =>
  line.querySelector<HTMLElement>(':not([data-more]) > button:not([role="checkbox"])');

/** `list`: what the rows are drawn from. */
export function useFocusOnMoved(list: unknown) {
  const jobId = useRef<string | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new list is what moves a row
  useEffect(() => {
    // Someone who went on to something else is left there.
    if (jobId.current === null || document.activeElement !== document.body) return;
    const line = document.getElementById(jobRowId(jobId.current));
    if (line) nameButton(line)?.focus();
    jobId.current = null;
  }, [list]);
  return (id: string) => {
    jobId.current = id;
  };
}
