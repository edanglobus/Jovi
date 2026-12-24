// Corrections whose answer comes after their form went (B469): `useLateSaves` with the correction's words
// and the opening of the panel each was sent from.
import { lateCorrection } from "../correction";
import { type LateSend, useLateSaves } from "./use-late-saves";
import { useVisit } from "./use-visit";

/** `visit`: the opening of the panel it was sent from. The same job opened again is another form. */
type Sent = LateSend & { visit: number };

export function useLateCorrections(businessId: string | null, jobId: string | null) {
  const saves = useLateSaves<Sent>(businessId, jobId, ({ jobTitle }, code) =>
    lateCorrection(jobTitle, code),
  );
  const visit = useVisit(jobId);
  return {
    ...saves,
    visitNow: visit.now,
    isHere: (sent: Sent) => sent.visit === visit.now(),
  };
}
