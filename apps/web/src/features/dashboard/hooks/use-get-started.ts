// The get started checklist beside the board (B330): its own read, so Today never waits for it, and
// Hide. Rules in ../get-started.ts.
import { type GetStarted, isGoneCode } from "@jovi/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useBusinesses } from "../../auth";
import { useVisible } from "../../ui";
import { codeOf, readGetStarted, sendHideGetStarted } from "../api";
import { GET_STARTED_REFRESH_MS, getStartedKey, isOver, mayGetStarted } from "../get-started";

/**
 * `started`: the checklist while its card shows, else null: loading, failed, hidden, done or not
 * theirs. `isWaiting`: the first answer is still on its way, so the card may come.
 */
export function useGetStarted(businessId: string | null): {
  started: GetStarted | null;
  isWaiting: boolean;
} {
  const businesses = useBusinesses();
  const visible = useVisible();
  const allowed = mayGetStarted(businesses, businessId);
  const { data, error, isFetched } = useQuery({
    queryKey: getStartedKey(businessId),
    queryFn: () => readGetStarted(businessId as string),
    enabled: ({ state }) => allowed && !isOver(state.data, codeOf(state.error)),
    refetchInterval: visible ? GET_STARTED_REFRESH_MS : false,
    // The app tries a failed read again; a refused one stays refused.
    retry: (count, failure) => count < 3 && !isGoneCode(codeOf(failure)),
    staleTime: 0,
    // A new visit asks again.
    gcTime: 0,
  });
  return {
    started: allowed && data && !isOver(data, codeOf(error)) ? data : null,
    isWaiting: allowed && !isFetched,
  };
}

/** Hide for one business. The card goes when the API answers, not before. */
export function useHideGetStarted(businessId: string) {
  const client = useQueryClient();
  const mutationKey = ["hide-get-started", businessId];
  const close = async (answer?: GetStarted) => {
    const queryKey = getStartedKey(businessId);
    // A read already on its way would bring the card back.
    await client.cancelQueries({ queryKey });
    client.setQueryData<GetStarted>(
      queryKey,
      (held) => held && { ...held, ...answer, show: false },
    );
  };
  const { mutate, isError, isPending } = useMutation({
    mutationKey,
    mutationFn: () => sendHideGetStarted(businessId),
    onSuccess: close,
    // Refused: the card is not theirs any more.
    onError: (error) => (isGoneCode(codeOf(error)) ? close() : undefined),
  });
  return {
    failed: isError,
    hiding: isPending,
    hide: () => {
      if (client.isMutating({ mutationKey }) === 0) mutate();
    },
  };
}
