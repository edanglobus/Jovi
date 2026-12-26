// Every read of Insights. A refusal (403, 404, no business) is held in place of the answer (`orRefused`), so
// names, phones and amounts can't come back when the next try fails another way.
import { codeOf, isGoneCode, isRefused, orRefused, type Refused } from "@jovi/shared";
import {
  hashKey,
  type Query,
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

/** Asks whose good answer is checked but not saved yet: TanStack Query saves it a few steps later. */
const landing = new WeakSet<Promise<unknown>>();
const isLanding = ({ promise }: Query) => promise !== undefined && landing.has(promise);

const holdsAnswer = ({ state }: Query) => state.data !== undefined && !isRefused(state.data);

/**
 * Any refusal drops every other answer held of that business, a read's or an export's (B691). A code can't say
 * why (a removed member also gets `not_found`), so nothing stays; what is on screen is asked again. A held refusal
 * has nothing to hide and stays, and so does the queued export. `keep` is the refused read's own key.
 * An answer about to be saved can't be stopped any more, so it is dropped right after, before the page draws it.
 */
function dropAfterRefusal(client: QueryClient, businessId: string | null, keep?: ReadKey) {
  countRefusal(client, businessId);
  const kept = keep && hashKey(keep);
  const drops = (query: Query) =>
    query.queryKey[2] === businessId &&
    query.queryKey[1] !== EXPORT_READ &&
    query.queryHash !== kept;
  const late = client.getQueryCache().findAll({
    queryKey: ["insights"],
    predicate: (query) => drops(query) && isLanding(query),
  });
  void client.resetQueries({
    queryKey: ["insights"],
    predicate: (query) => drops(query) && !isLanding(query) && holdsAnswer(query),
  });
  for (const { promise, queryKey } of late) {
    // Runs just after the save: TanStack Query waited for this promise first. Two refusals before it reset
    // once: the second finds no answer held.
    const drop = () => client.resetQueries({ queryKey, exact: true, predicate: holdsAnswer });
    void promise?.then(drop, drop);
  }
}

/** A refused export (count, file, queue, poll or payroll) drops what the cards of its business hold (B691). */
export async function orDrop<T>(
  client: QueryClient,
  businessId: string | null,
  ask: () => Promise<T>,
) {
  try {
    return await ask();
  } catch (error) {
    if (isGoneCode(codeOf(error))) dropAfterRefusal(client, businessId);
    throw error;
  }
}

/**
 * A refusal drops the other answers. A first answer on its way is not reset (reads refused together would
 * restart each other without end): it is dropped when it lands, and asked again (B605).
 * A replaced read runs on, and its late refusal drops its own card's newer answer too. No loop: a reset needs a
 * good answer held, and the ask it starts holds none, so no refusal replaces that ask; refused, it is held and stays.
 * The signal is touched only after the answer: a read that uses it earlier is stopped when its card leaves the screen.
 */
async function readOrDrop<T>(context: QueryFunctionContext, read: Read<T>): Promise<T | Refused> {
  const { client } = context;
  const { queryKey, queryFn } = read;
  const businessId = queryKey[2];
  const before = refusalsOf(client, businessId);
  const answer = await orRefused(queryFn);
  if (isRefused(answer)) {
    const replaced = context.signal.aborted;
    dropAfterRefusal(client, businessId, replaced ? undefined : queryKey);
    return answer;
  }
  if (refusalsOf(client, businessId) === before) {
    // A replaced read's answer is never saved, and the promise is its newer ask's.
    const promise = client.getQueryCache().find({ queryKey, exact: true })?.promise;
    if (promise && !context.signal.aborted) {
      landing.add(promise);
      // Runs just after the save, as `drop` above: from then on it is a held answer like any other.
      const saved = () => landing.delete(promise);
      void promise.then(saved, saved);
    }
    return answer;
  }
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
