// Calls that failed after their job's panel closed or moved to another job (B443, B374): one per job,
// newest first, for the page's banner. Opening that job, or another business, drops its line.
import { useState } from "react";

/** One of the page's banners for a call that failed after its panel closed. */
export type LateFailure = {
  jobId: string;
  title: string;
  reason: string;
  /** It worked, and only the page can say so (B700). */
  isDone?: true;
  onClose: () => void;
};

/** Two panels of one page can fail for the same job: one line for it. */
export function lateOnce(first: LateFailure[], second: LateFailure[]): LateFailure[] {
  const said = new Set(first.map((one) => `${one.jobId} ${one.title}`));
  return [...first, ...second.filter((one) => !said.has(`${one.jobId} ${one.title}`))];
}

type Send = { businessId: string; jobId: string };
type Late<S> = { code: string | null; send: S };

export function useLateFailures<S extends Send>(
  businessId: string | null,
  openJobId: string | null,
) {
  const [late, setLate] = useState<Late<S>[]>([]);
  // Set during render, so B never shows A's. An open job says its failures in its own panel.
  const stays = ({ send }: Late<S>) => send.businessId === businessId && send.jobId !== openJobId;
  if (!late.every(stays)) setLate(late.filter(stays));
  const drop = (jobId: string) => setLate((all) => all.filter(({ send }) => send.jobId !== jobId));
  return {
    late,
    drop,
    add: (one: Late<S>) =>
      setLate((all) => [one, ...all.filter(({ send }) => send.jobId !== one.send.jobId)]),
  };
}
