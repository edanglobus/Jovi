// Closes that worked while their job could not be shown (B700): the job or its page was refused, so the page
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
type Worked = { place: string; jobId: string };

const NONE: readonly string[] = [];
/** The same list when nothing changes, so a render can compare it. */
const withPlace = (all: readonly string[], place: string) =>
  all.includes(place) ? all : [...all, place];
const without = (all: readonly string[], place: string) =>
  all.includes(place) ? all.filter((one) => one !== place) : all;

export function useHiddenClose({ businessId, jobId }: Here, detail: JobDetailView) {
  const client = useQueryClient();
  const place = placeOf({ businessId, jobId });
  const [last, setLast] = useState({ businessId, jobId, hidden: NONE });
  /** The jobs a refusal took from view, until they show again. */
  const hiddenNow = () => {
    if (last.businessId !== businessId) return NONE;
    if (detail.state === "ready") return without(last.hidden, place);
    if (detail.refused) return withPlace(last.hidden, place);
    const isLeft = last.jobId !== null && jobId === null && isPageRefused(client, last.jobId);
    return isLeft ? withPlace(last.hidden, placeOf(last)) : last.hidden;
  };
  const hidden = hiddenNow();
  if (last.businessId !== businessId || last.jobId !== jobId || last.hidden !== hidden) {
    setLast({ businessId, jobId, hidden });
  }

  const [worked, setWorked] = useState<readonly Worked[]>([]);
  // Of a job in view its panel says it, and of one the person left nothing does.
  const stays = (one: Worked) => hidden.includes(one.place) || one.place === place;
  if (!worked.every(stays)) setWorked(worked.filter(stays));

  const drop = (gone: string) => setWorked((all) => all.filter((one) => one.place !== gone));
  return {
    lines: worked
      .filter((one) => hidden.includes(one.place))
      .map(
        (one): LateFailure => ({
          jobId: one.jobId,
          title: t("jobs.close.closed"),
          reason: "",
          isDone: true,
          onClose: () => drop(one.place),
        }),
      ),
    noteWorked: (of: { businessId: string; jobId: string }) =>
      setWorked((all) => [
        { place: placeOf(of), jobId: of.jobId },
        ...all.filter((one) => one.place !== placeOf(of)),
      ]),
  };
}
