// Who is free at the chosen time, while New job is in front. Rules: ../free-at.ts
import { type JobType, waitUntil } from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { api } from "../../auth";
import { useAppActive } from "../../shell";
import { answerFor, freeAtOptions, isFirstAsk, settleAfter, timeToAsk } from "../free-at";
import type { WhoView } from "../who";

/** The length can be typed: ask once it rests. */
const SETTLE_MS = 250;

/** The value once it has not changed for a moment; null from the first change. */
function useSettled(value: string | null): string | null {
  const [settled, setSettled] = useState<string | null>(null);
  useEffect(() => {
    setSettled(null);
    return settleAfter(SETTLE_MS, () => setSettled(value));
  }, [value]);
  return settled === value ? settled : null;
}

/** Draws again when this UTC time comes: a passed time has no answer. */
function useRenderAt(time: string | null): void {
  const [woken, setWoken] = useState(0);
  // biome-ignore lint/correctness/useExhaustiveDependencies: a far time needs one more wait after each wake
  useEffect(() => {
    const wait = waitUntil(time, new Date());
    return wait === null ? undefined : settleAfter(wait, () => setWoken((count) => count + 1));
  }, [time, woken]);
}

export function useFreeAt({
  businessId,
  who,
  jobType,
}: {
  businessId: string;
  /** null while the draft loads. */
  who: WhoView | null;
  jobType: JobType | undefined;
}) {
  const active = useAppActive();
  // In the back nothing is asked and the answer goes, so an old count never shows.
  const wanted = active && who ? timeToAsk(who, jobType, new Date()) : null;
  useRenderAt(wanted?.start ?? null);
  const isSettled = useSettled(wanted && `${wanted.start} ${wanted.minutes}`) !== null;
  const answer = useQuery(
    freeAtOptions(businessId, isSettled ? wanted : null, (route, input) => api.call(route, input)),
  );
  return {
    /** The view with who is free at its own time; another time or length than the answer's: not known. */
    addTo(view: WhoView): WhoView {
      const techs = answerFor(active ? timeToAsk(view, jobType, new Date()) : null, answer);
      return { ...view, later: { techs, isAsking: wanted !== null && isFirstAsk(techs, answer) } };
    },
  };
}
