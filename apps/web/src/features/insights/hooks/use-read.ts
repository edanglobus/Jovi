// Every read of Insights. A refusal (403, 404, no business) is held in place of the answer (`orRefused`), so
// names, phones and amounts can't come back when the next try fails another way.
import { codeOf, isRefused, orRefused } from "@jovi/shared";
import { type QueryClient, useQuery } from "@tanstack/react-query";

/** ["insights", the read, the business, ...what is asked]. */
type ReadKey = readonly ["insights", string, string | null, ...(string | null)[]];

export interface Read<T> {
  queryKey: ReadKey;
  queryFn: () => Promise<T>;
  enabled: boolean;
}

async function readOrDrop<T>(client: QueryClient, { queryKey, queryFn }: Read<T>) {
  const answer = await orRefused(queryFn);
  // Refused for one month: what is held of the others is no longer theirs to see either.
  if (isRefused(answer)) {
    client.removeQueries({ queryKey: queryKey.slice(0, 3), type: "inactive" });
  }
  return answer;
}

export function useRead<T extends object>(read: Read<T>) {
  const query = useQuery({
    queryKey: read.queryKey,
    queryFn: ({ client }) => readOrDrop(client, read),
    enabled: read.enabled,
    staleTime: 0,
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
