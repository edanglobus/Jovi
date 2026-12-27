import { getMyLogin, valueOrThrow } from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import { api, useSignedIn } from "../../auth";

const FIVE_MINUTES = 5 * 60 * 1000;

/**
 * The signed-in person's own name, as the web's greeting reads it. Undefined until read. Not
 * `myLoginQuery`'s read: an edit of the login puts an answer without a name there.
 */
export function useMyName(): string | null | undefined {
  const userId = useSignedIn()?.userId;
  const { data } = useQuery({
    queryKey: ["myName", userId],
    queryFn: async () => valueOrThrow(await api.call(getMyLogin, {})).name,
    enabled: userId !== undefined,
    staleTime: FIVE_MINUTES,
  });
  return data;
}
