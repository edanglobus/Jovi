// Every read of Insights. A refusal (403, 404, no business) is held in place of the answer (`orRefused`), so
// names, phones and amounts can't come back when the next try fails another way.
import { codeOf, isRefused, orRefused, type Refused } from "@jovi/shared";
import {
  hashKey,
  type QueryClient,
  type QueryFunctionContext,
  useQuery,
} from "@tanstack/react-query";

/** ["insights", the read, the business, ...what is asked]. */
type ReadKey = readonly ["insights", string, string | null, ...(string | null)[]];

export interface Read<T> {
  queryKey: ReadKey;
  queryFn: () => Promise<T>;
  enabled: boolean;
}

/** The second part of the queued export's key: a state and a count, with its own refusal (`use-export.ts`). */
export const EXPORT_READ = "export";

/** Refusals so far, by business. Beside the client, so a new session starts clean. */
const refusals = new WeakMap<QueryClient, Map<string | null, number>>();
const refusalsOf = (client: QueryClient, businessId: string | null) =>
  refusals.get(client)?.get(businessId) ?? 0;
function countRefusal(client: QueryClient, businessId: string | null) {
  const counts = refusals.get(client) ?? new Map<string | null, number>();
  refusals.set(client, counts.set(businessId, refusalsOf(client, businessId) + 1));
}

/**
 * Any refusal drops every other answer held of that business. A code can't say why (a removed member
 * also gets `not_found`), so nothing stays; what is on screen is asked again. A held refusal has
 * nothing to hide and stays, and so does the queued export. A first answer on its way is not reset (reads
 * refused together would restart each other without end): it is dropped when it lands, and asked again (B605).
 * A replaced read runs on, and its late refusal drops its own card's newer answer too. No loop: a reset needs a
 * good answer held, and the ask it starts holds none, so no refusal replaces that ask; refused, it is held and stays.
 * The signal is touched only after the answer: a read that uses it earlier is stopped when its card leaves the screen.
 */
async function readOrDrop<T>(context: QueryFunctionContext, read: Read<T>): Promise<T | Refused> {
  const { client } = context;
  const { queryKey, queryFn } = read;
  const [root, , businessId] = queryKey;
  const before = refusalsOf(client, businessId);
  const answer = await orRefused(queryFn);
  if (isRefused(answer)) {
    countRefusal(client, businessId);
    const replaced = context.signal.aborted;
    void client.resetQueries({
      queryKey: [root],
      predicate: ({ queryKey: other, queryHash, state }) =>
        other[2] === businessId &&
        other[1] !== EXPORT_READ &&
        (replaced || queryHash !== hashKey(queryKey)) &&
        state.data !== undefined &&
        !isRefused(state.data),
    });
    return answer;
  }
  if (refusalsOf(client, businessId) === before) return answer;
  // Its card left the screen: forget the read (this aborts it), so the old answer is neither held nor asked again.
  client.removeQueries({
    queryKey,
    exact: true,
    predicate: (query) => query.getObserversCount() === 0,
  });
  return context.signal.aborted ? answer : readOrDrop(context, read);
}

export function useRead<T extends object>(read: Read<T>) {
  const query = useQuery({
    queryKey: read.queryKey,
    queryFn: (context) => readOrDrop(context, read),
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
