// A close that worked while its job could not be shown (B700): the job or its page was refused, so the page
// says it. Told from a panel the person closed by the reads on screen as the job leaves.
// Spec: agent-os/specs/2026-12-26-1130-refusal-forgets-customer
import { codeOf, isGoneCode } from "@jovi/shared";
import { type QueryClient, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { t } from "../../../i18n";
import type { JobDetailView } from "./use-job-detail";
import type { LateFailure } from "./use-late-failures";
import { placeOf } from "./use-lost-closes";

/** A refused read of the page itself: a part of the job, such as its share, may be refused alone. */
const isPageRefused = (client: QueryClient, jobId: string) =>
  client
    .getQueryCache()
    .findAll({ type: "active" })
    .some(({ queryKey, state }) => isGoneCode(codeOf(state.error)) && !queryKey.includes(jobId));

type Here = { businessId: string | null; jobId: string | null };

export function useHiddenClose({ businessId, jobId }: Here, detail: JobDetailView) {
  const client = useQueryClient();
  const place = placeOf({ businessId, jobId });
  const [last, setLast] = useState({ businessId, jobId, hidden: null as string | null });
  /** The last job that a refusal took from view. */
  const hiddenNow = () => {
    if (last.businessId !== businessId) return null;
    if (detail.state === "ready") return last.hidden === place ? null : last.hidden;
    if (detail.refused) return place;
    const isLeft = last.jobId !== null && jobId === null && isPageRefused(client, last.jobId);
    return isLeft ? placeOf(last) : last.hidden;
  };
  const hidden = hiddenNow();
  if (last.businessId !== businessId || last.jobId !== jobId || last.hidden !== hidden) {
    setLast({ businessId, jobId, hidden });
  }

  const [worked, setWorked] = useState<{ place: string; jobId: string } | null>(null);
  // Of a job in view its panel says it, and of one the person left nothing does.
  if (worked && worked.place !== hidden && worked.place !== place) setWorked(null);

  const line: LateFailure | null = worked && {
    jobId: worked.jobId,
    title: t("jobs.close.closed"),
    reason: "",
    isDone: true,
    onClose: () => setWorked(null),
  };
  return {
    lines: line && worked?.place === hidden ? [line] : [],
    noteWorked: (of: { businessId: string; jobId: string }) =>
      setWorked({ place: placeOf(of), jobId: of.jobId }),
  };
}
