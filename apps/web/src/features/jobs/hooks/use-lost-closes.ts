// Closes with no answer, or a 5xx (B321): the job may be closed by now. Kept by business and job, also
// once the panel is gone, until a close is sure: a later "it changed" must not say nothing was saved.
import { useState } from "react";
import { t } from "../../../i18n";
import { type FailedStep, lateCloseFailure, mayHaveSaved } from "../close";

type Of = { businessId: string | null; jobId: string | null };

export const placeOf = ({ businessId, jobId }: Of) => `${businessId} ${jobId}`;

export function useLostCloses() {
  const [lost, setLost] = useState<readonly string[]>([]);
  const forget = (of: Of) => setLost((all) => all.filter((one) => one !== placeOf(of)));
  /** What to say when this job moved on. */
  const changedWords = (of: Of) =>
    t(lost.includes(placeOf(of)) ? "jobs.close.maybeSaved" : "jobs.close.changed");
  return {
    changedWords,
    forget,
    note: (of: Of, { step, code }: FailedStep) => {
      if (step === "close" && mayHaveSaved(code)) setLost((all) => [...all, placeOf(of)]);
    },
    /** A failure for the page or the job's panel, after its form went. */
    lateWords: (of: Of, title: string, failed: FailedStep) =>
      lateCloseFailure(title, failed, changedWords(of)),
  };
}
