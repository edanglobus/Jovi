// Asks several techs from a job's line in Today or Jobs (B944): the first who says yes gets it. The page holds it, as the
// line moves to another group with the answer. A tech who takes no jobs then is left out, not a reason to refuse all.
import { type ActionKeys, actionKeys, codeOf } from "@jovi/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { t } from "../../../i18n";
import { askSeveral } from "../api";
import { lateSendFailure } from "../offers";
import { useOnePerJob } from "./use-one-per-job";

interface Ask {
  businessId: string;
  jobId: string;
  /** The customer's name, else the job's type. */
  what: string;
  techIds: readonly string[];
}

export type AskTechs = ReturnType<typeof useAskTechs>;

export function useAskTechs(
  businessId: string | null,
  sayDone: (title: string, tone?: "error") => void,
) {
  const client = useQueryClient();
  const calls = useOnePerJob();
  // The same techs again after no answer: the same key, so nobody gets a second push (B698). By job, as another
  // line can be asked in between.
  const [keys] = useState(() => new Map<string, ActionKeys>());
  const keysOf = (jobId: string) => {
    const kept = keys.get(jobId) ?? actionKeys(() => crypto.randomUUID());
    keys.set(jobId, kept);
    return kept;
  };
  const wish = ({ techIds }: Ask) => techIds.toSorted();
  // Another business never hears of this one's jobs.
  const shown = useRef(businessId);
  useEffect(() => {
    shown.current = businessId;
  }, [businessId]);
  const say = (one: Ask, ...message: Parameters<typeof sayDone>) => {
    if (one.businessId === shown.current) sayDone(...message);
  };
  const ask = useMutation({
    mutationFn: (one: Ask) =>
      askSeveral(one.businessId, one.jobId, [...one.techIds], keysOf(one.jobId).keyFor(wish(one))),
    onSuccess: ({ askedTechIds }, one) => {
      keys.delete(one.jobId);
      const count = askedTechIds.length;
      if (count > 0) say(one, t("jobs.ask.sent", { what: one.what, count }));
      else say(one, t("jobs.ask.nobody", { what: one.what }), "error");
    },
    onError: (error, one) => {
      const { title, reason } = lateSendFailure(one.what, codeOf(error));
      say(one, `${title}. ${reason}`, "error");
    },
    onSettled: (_answer, _error, { jobId }) => {
      calls.end(jobId);
      void client.invalidateQueries({ queryKey: ["jobs"] });
      void client.invalidateQueries({ queryKey: ["dashboard"] });
    },
  });
  return {
    isAsking: calls.isWaiting,
    onAsk: (jobId: string, what: string, techIds: readonly string[]) => {
      if (businessId === null || techIds.length === 0 || !calls.start(jobId)) return;
      ask.mutate({ businessId, jobId, what, techIds });
    },
  };
}
