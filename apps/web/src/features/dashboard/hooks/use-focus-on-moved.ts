// A job that got a tech or its next step moves to another group, and the button that was pressed goes with
// the old row. The keyboard goes on from the job, not from the top of the page (B904).
import type { Board } from "@jovi/shared";
import { useEffect, useRef } from "react";

export const dayRowId = (jobId: string) => `day-job-${jobId}`;

export function useFocusOnMoved(board: Board) {
  const jobId = useRef<string | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new board is what moves a row
  useEffect(() => {
    // Someone who went on to something else is left there.
    if (jobId.current === null || document.activeElement !== document.body) return;
    document.getElementById(dayRowId(jobId.current))?.querySelector("button")?.focus();
    jobId.current = null;
  }, [board]);
  return (id: string) => {
    jobId.current = id;
  };
}
