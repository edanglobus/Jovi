// The tech's offer, Accept and Pass (F2). Rules live in ../offer.ts; this wires them to React.
import { acceptOffer, declineOffer, getOffer, type JobWork, type OfferView } from "@jovi/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { api, valueOrThrow } from "../../auth";
import { type AcceptOutcome, acceptOutcome, type DeclineOutcome, declineOutcome } from "../offer";
import { jobRoute, workKey } from "./use-job-work";

export const offerKey = (businessId: string, jobId: string) => ["offer", businessId, jobId];

export function useOffer(businessId: string, jobId: string) {
  const queryClient = useQueryClient();
  const [answer, setAnswer] = useState<AcceptOutcome | DeclineOutcome | null>(null);
  const offer = useQuery({
    queryKey: offerKey(businessId, jobId),
    queryFn: async () =>
      valueOrThrow(await api.call(getOffer, { params: { jobId }, query: { businessId } })).offer,
  });

  const accept = useMutation({
    mutationFn: async (shown: OfferView) => {
      const result = await api.call(acceptOffer, { params: { jobId }, body: { businessId } });
      const outcome = acceptOutcome(result);
      if (result.ok) {
        // The answer already holds the job and who to call: the job screen shows it at once.
        const work: JobWork = { ...result.value, jobType: shown.jobType };
        queryClient.setQueryData(workKey(businessId, jobId), work);
        router.replace(jobRoute(businessId, jobId));
      }
      setAnswer(outcome);
    },
  });

  const pass = useMutation({
    mutationFn: async () => {
      const outcome = declineOutcome(
        await api.call(declineOffer, { params: { jobId }, body: { businessId } }),
      );
      setAnswer(outcome);
      if (outcome.kind === "done") {
        void queryClient.invalidateQueries({ queryKey: offerKey(businessId, jobId) });
        router.back();
      }
    },
  });

  return { offer, accept, pass, answer };
}
