// Which opening of a form a call was sent from (B469, B587): the same job opened again is another form.
import { useEffect, useRef } from "react";

/** Another job, or none, is a new visit by itself; a form that opens or closes on its job calls `next`. */
export function useVisit(jobId: string | null) {
  const visit = useRef(0);
  const next = () => {
    visit.current += 1;
  };
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs when another job, or none, is open
  useEffect(next, [jobId]);
  return { next, now: () => visit.current };
}
