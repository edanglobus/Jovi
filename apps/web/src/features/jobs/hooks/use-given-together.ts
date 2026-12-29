// Which jobs were given together (B927), so one message counts them and a question about one of them says which it is.
import { useRef, useState } from "react";

type Batch = { to: string; given: number };

export type GivenTogether = ReturnType<typeof useGivenTogether>;

export function useGivenTogether() {
  // Read when an answer comes, which runs what stood when its job was sent.
  const batches = useRef(new Map<string, Batch>());
  const [ids, setIds] = useState<ReadonlySet<string>>(new Set());
  const show = () => setIds(new Set(batches.current.keys()));
  /** Answered, kept, or given again on its own. */
  const drop = (jobId: string) => {
    if (batches.current.delete(jobId)) show();
  };
  return {
    start: (jobIds: readonly string[], to: string) => {
      const batch = { to, given: 0 };
      for (const id of jobIds) {
        if (jobIds.length > 1) batches.current.set(id, batch);
        else batches.current.delete(id);
      }
      show();
    },
    drop,
    /** How many of its batch have their tech with this one; 1 for a job on its own. */
    onGiven: (jobId: string, to: string): number => {
      const batch = batches.current.get(jobId);
      drop(jobId);
      if (!batch || batch.to !== to) return 1;
      batch.given += 1;
      return batch.given;
    },
    has: (jobId: string) => ids.has(jobId),
  };
}
