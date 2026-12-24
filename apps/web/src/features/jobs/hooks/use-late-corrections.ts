// Corrections whose answer comes after their form went (B469): `useLateSaves` with the correction's words
// and the opening of the panel each was sent from.
import { useEffect, useRef } from "react";
import { lateCorrection } from "../correction";
import { type LateSend, useLateSaves } from "./use-late-saves";

/** `visit`: the opening of the panel it was sent from. The same job opened again is another form. */
type Sent = LateSend & { visit: number };

export function useLateCorrections(businessId: string | null, jobId: string | null) {
  const saves = useLateSaves<Sent>(businessId, jobId, ({ jobTitle }, code) =>
    lateCorrection(jobTitle, code),
  );
  const visit = useRef(0);
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs when another job, or none, is open
  useEffect(() => {
    visit.current += 1;
  }, [jobId]);
  return {
    ...saves,
    visitNow: () => visit.current,
    isHere: (sent: Sent) => sent.visit === visit.current,
  };
}
