// Every read of Insights. A refusal (403, 404, no business) is held in place of the answer (`orRefused`), so
// names, phones and amounts can't come back when the next try fails another way.
import { codeOf, isRefused, orRefused } from "@jovi/shared";
import { hashKey, type QueryClient, useQuery } from "@tanstack/react-query";

/** ["insights", the read, the business, ...what is asked]. */
type ReadKey = readonly ["insights", string, string | null, ...(string | null)[]];

export interface Read<T> {
  queryKey: ReadKey;
  queryFn: () => Promise<T>;
  enabled: boolean;
}

/**
 * Any refusal drops every other answer held of that business. A code can't say why (a removed member
 * also gets `not_found`), so nothing stays; what is on screen is asked again. A held refusal has
 * nothing to hide and stays.
 */
async function readOrDrop<T>(client: QueryClient, { queryKey, queryFn }: Read<T>) {
  const answer = await orRefused(queryFn);
  if (isRefused(answer)) {
    const [root, , businessId] = queryKey;
    void client.resetQueries({
      queryKey: [root],
      predicate: ({ queryKey: other, queryHash, state }) =>
        other[2] === businessId &&
        queryHash !== hashKey(queryKey) &&
        state.data !== undefined &&
        !isRefused(state.data),
    });
  }
  return answer;
}

export function useRead<T extends object>(read: Read<T>) {
  const query = useQuery({
    queryKey: read.queryKey,
    queryFn: ({ client }) => readOrDrop(client, read),
    enabled: read.enabled,
    // A refused read is asked again only on these three and on Try again. If it were old at once, a card
    // that waits for the month would ask, drop the month, wait and ask again, without end.
    staleTime: ({ state }) => (isRefused(state.data) ? Number.POSITIVE_INFINITY : 0),
    refetchOnMount: "always",
    refetchOnWindowFocus: "always",
    refetchOnReconnect: "always",
  });
  const refused = isRefused(query.data) ? query.data.refused : null;
  const data = isRefused(query.data) ? undefined : query.data;
  return {
    data,
    isPending: query.isPending,
    hasData: data !== undefined,
    errorCode: refused ?? (query.error ? (codeOf(query.error) ?? "internal") : null),
    refetch: () => {
      void query.refetch();
    },
  };
}
