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

/** The reads that need `analytics.view_all`. The others have their own permission, or none. */
const VIEW_ALL_READS = [
  "owner",
  "month",
  "money-to-act-on",
  "returning-customers",
  "tech-pay",
  "history",
];

/** The held reads a refusal is also about: all of the business's, or one tech's months when no such tech. */
function alsoRefused([root, name, businessId, techId]: ReadKey, code: string) {
  if (name === "owner" && techId && code === "not_found") {
    return [[root, name, businessId, techId]];
  }
  return VIEW_ALL_READS.includes(name) ? VIEW_ALL_READS.map((one) => [root, one, businessId]) : [];
}

async function readOrDrop<T>(client: QueryClient, { queryKey, queryFn }: Read<T>) {
  const answer = await orRefused(queryFn);
  if (isRefused(answer)) {
    for (const held of alsoRefused(queryKey, answer.refused)) {
      client.removeQueries({ queryKey: held, type: "inactive" });
      // On screen: the refusal takes the answer's place, as a removed one would be asked again and again.
      client.setQueriesData({ queryKey: held, type: "active" }, (was: unknown) => was && answer);
    }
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
