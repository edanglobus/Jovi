// Reads that hold names or money, page by page (B731) or in one answer (B743): a refusal takes every held
// copy, and is old at once.
import { isRefused, orRefused, pagesOrRefused, type Refused } from "@jovi/shared";
import type { QueryClient, QueryKey } from "@tanstack/react-query";

/** How long an answer is shown before it is asked again, when a read doesn't say. */
export const FRESH_READ_MS = 30_000;

type Pages = { pages: readonly (object | Refused)[] };
type HeldRead = { state: { data?: unknown } };

const wasRefused = ({ state: { data } }: HeldRead) =>
  isRefused(data) || isRefused(pagesOrRefused((data as Pages | undefined)?.pages));

/** `staleTime` of such a read: access may be back, so a refusal is asked again at once. */
export const listStaleTime = (read: HeldRead): number => (wasRefused(read) ? 0 : FRESH_READ_MS);

/** One still on its way can't bring names back. */
async function refuseHeld(client: QueryClient, queryKey: QueryKey, answer: object) {
  const held = { queryKey, predicate: (read: HeldRead) => !wasRefused(read) };
  await client.cancelQueries(held);
  client.setQueriesData(held, answer);
}

/** Every held list under this key becomes the refusal. */
export const refuseLists = (client: QueryClient, queryKey: QueryKey, code: string) =>
  refuseHeld(client, queryKey, { pages: [{ refused: code }], pageParams: [undefined] });

/** The same for reads that are one answer, not pages. */
export const refuseAnswers = (client: QueryClient, queryKey: QueryKey, code: string) =>
  refuseHeld(client, queryKey, { refused: code });

/**
 * `orRefused` that also takes what else the refusal ends. In the read and not in an effect, so it works
 * when the screen was left before the answer came.
 */
export async function orRefuseHeld<T>(
  read: () => Promise<T>,
  refuseOthers: (code: string) => Promise<unknown>,
): Promise<T | Refused> {
  const answer = await orRefused(read);
  if (isRefused(answer)) await refuseOthers(answer.refused);
  return answer;
}
