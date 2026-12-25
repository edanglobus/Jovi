// One call per job at a time (B587): a call with no answer yet never holds up another job's.
import { useRef, useState } from "react";

export function useOnePerJob() {
  // Set at once, before React shows the call as waiting: two quick presses send one call.
  const inFlight = useRef(new Set<string>());
  const [waiting, setWaiting] = useState<string[]>([]);
  return {
    isWaiting: (jobId: string | null) => jobId !== null && waiting.includes(jobId),
    /** False when this job's call is still on its way: send nothing. */
    start: (jobId: string): boolean => {
      if (inFlight.current.has(jobId)) return false;
      inFlight.current.add(jobId);
      setWaiting((all) => [...all, jobId]);
      return true;
    },
    end: (jobId: string) => {
      inFlight.current.delete(jobId);
      setWaiting((all) => all.filter((id) => id !== jobId));
    },
  };
}
