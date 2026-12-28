// What the job's tech asked the owner to fix (B69), for the page Today's Review opens. A failed or
// refused read shows nothing: the rest of the page stands without it.
import { listFixRequests, orRefused, unlessRefused } from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import { api, valueOrThrow } from "../../auth";
import { openQuestionOf } from "../past-job";

/** The most the API gives in one page: more open questions than that is no small business. */
const MOST = 100;

export function useOpenQuestion(businessId: string, jobId: string, canSee: boolean) {
  const query = useQuery({
    queryKey: ["openQuestions", businessId],
    enabled: canSee,
    // Review opens the page for a question that may be seconds old.
    staleTime: 0,
    queryFn: () =>
      orRefused(
        async () =>
          valueOrThrow(
            await api.call(listFixRequests, { query: { businessId, state: "open", limit: MOST } }),
          ).items,
      ),
  });
  return canSee ? openQuestionOf(unlessRefused(query.data), jobId) : null;
}
