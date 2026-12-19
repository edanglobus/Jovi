// The tech's offer, Accept and Pass (F2). Rules live in ../offer.ts; this wires them to React.
import { acceptOffer, declineOffer, getOffer, type OfferView } from "@jovi/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { ApiFailure, api, useSignedIn, valueOrThrow } from "../../auth";
import { type AcceptOutcome, afterAccept, afterDecline, type DeclineOutcome } from "../offer";
import { jobRoute } from "../routes";
import { workKeyFor } from "./use-job-work";
import { offersKey } from "./use-offer-list";

export const offerKey = (businessId: string, jobId: string) => ["offer", businessId, jobId];

export function useOffer(businessId: string, jobId: string) {
  const queryClient = useQueryClient();
  const userId = useSignedIn()?.userId;
  const [answer, setAnswer] = useState<AcceptOutcome | DeclineOutcome | null>(null);
  const offer = useQuery({
    queryKey: offerKey(businessId, jobId),
    queryFn: async () =>
      valueOrThrow(await api.call(getOffer, { params: { jobId }, query: { businessId } })).offer,
  });

  const accept = useMutation({
    mutationFn: async (shown: OfferView) => {
      const step = afterAccept(
        await api.call(acceptOffer, { params: { jobId }, body: { businessId } }),
        shown.jobType,
      );
      setAnswer(step.outcome);
      // The job screen reads a Read<JobWork>: a fresh answer, not the saved copy.
      if (step.work) {
        queryClient.setQueryData(workKeyFor(userId, businessId, jobId), {
          value: step.work,
          saved: false,
        });
      }
      if (step.open === "job") router.replace(jobRoute(businessId, jobId));
    },
  });

  const pass = useMutation({
    mutationFn: async () => {
      const step = afterDecline(
        await api.call(declineOffer, { params: { jobId }, body: { businessId } }),
      );
      setAnswer(step.outcome);
      if (!step.goBack) return;
      void queryClient.invalidateQueries({ queryKey: offerKey(businessId, jobId) });
      void queryClient.invalidateQueries({ queryKey: offersKey });
      router.back();
    },
  });

  const errorCode = offer.error instanceof ApiFailure ? offer.error.code : null;
  return { offer, errorCode, accept, pass, answer };
}
