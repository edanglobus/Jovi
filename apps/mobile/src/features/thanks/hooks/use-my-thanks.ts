// What was said about my done jobs, until I say "Got it" (B867). Extra, so a failed read shows nothing.
import { listMyThanks, type MyThanks, markThanksSeen } from "@jovi/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useIsFocused } from "expo-router";
import { api, useSignedIn, valueOrThrow } from "../../auth";
import { useAppActive } from "../../shell";

export function useMyThanks() {
  const client = useQueryClient();
  const queryKey = ["myThanks", useSignedIn()?.userId ?? ""];
  const isInFront = [useIsFocused(), useAppActive()].every(Boolean);
  const { data = [] } = useQuery({
    queryKey,
    queryFn: async () => valueOrThrow(await api.call(listMyThanks, {})).thanks,
    // Back in front: read again.
    enabled: isInFront,
    staleTime: 0,
  });
  const gotIt = useMutation({
    mutationFn: async (thanksId: string) => {
      const answer = await api.call(markThanksSeen, { params: { thanksId } });
      // Gone meanwhile: nothing to say "Got it" to.
      if (!answer.ok && answer.error.code !== "not_found") valueOrThrow(answer);
    },
    onSuccess: async (_, thanksId) => {
      await client.cancelQueries({ queryKey });
      client.setQueryData<MyThanks[]>(queryKey, (held) =>
        held?.filter(({ id }) => id !== thanksId),
      );
    },
  });
  const [first] = data;
  return {
    first,
    more: Math.max(0, data.length - 1),
    isSending: gotIt.isPending,
    hasFailed: gotIt.isError && gotIt.variables === first?.id,
    onGotIt: () => first && gotIt.mutate(first.id),
  };
}
