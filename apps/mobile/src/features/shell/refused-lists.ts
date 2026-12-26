// Lists read page by page that hold names (B731): a refusal takes every held copy, and is old at once.
import { isRefused, pagesOrRefused, type Refused } from "@jovi/shared";
import type { QueryClient, QueryKey } from "@tanstack/react-query";

/** How long an answer is shown before it is asked again, when a read doesn't say. */
export const FRESH_READ_MS = 30_000;

type Pages = { pages: readonly (object | Refused)[] };
type HeldList = { state: { data?: unknown } };

const wasRefused = ({ state }: HeldList) =>
  isRefused(pagesOrRefused((state.data as Pages | undefined)?.pages));

/** `staleTime` of such a list: access may be back, so a refusal is asked again at once. */
export const listStaleTime = (list: HeldList): number => (wasRefused(list) ? 0 : FRESH_READ_MS);

/** Every held list under this key becomes the refusal; one still on its way can't bring names back. */
export async function refuseLists(client: QueryClient, queryKey: QueryKey, code: string) {
  const held = { queryKey, predicate: (list: HeldList) => !wasRefused(list) };
  await client.cancelQueries(held);
  client.setQueriesData(held, { pages: [{ refused: code }], pageParams: [undefined] });
}
