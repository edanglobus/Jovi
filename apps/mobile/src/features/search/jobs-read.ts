// One page of the Jobs tab, from the route the person may ask (B505). Plain TS, so the rule "a refused
// list leaves the screen" is tested without React.
import {
  type ApiClient,
  codeOf,
  isGoneCode,
  type JobSearchPage,
  type JobsTablePage,
  onePage,
  searchJobs,
  searchJobsTable,
  valueOrThrow,
} from "@jovi/shared";
import { hashKey, type InfiniteData, type QueryKey, replaceEqualDeep } from "@tanstack/react-query";
import type { jobsAsk } from "./jobs-tab";

/** Every Jobs list read starts with it: another feature that changes a job reads the list again. */
export const jobsSearchKey = ["jobsSearch"];

export type JobsAnswer =
  | { kind: "table"; page: JobsTablePage }
  | { kind: "own"; page: JobSearchPage }
  | { kind: "refused"; code: string };

/**
 * A refusal is an answer, not an error: TanStack Query keeps the last good data under an error, so
 * the names would come back when the next read gets no answer.
 */
export async function readJobsPage(
  api: Pick<ApiClient, "call">,
  ask: ReturnType<typeof jobsAsk>,
): Promise<JobsAnswer> {
  try {
    return ask.kind === "table"
      ? { kind: "table", page: valueOrThrow(await api.call(searchJobsTable, { body: ask.body })) }
      : { kind: "own", page: valueOrThrow(await api.call(searchJobs, { body: ask.body })) };
  } catch (error) {
    const code = codeOf(error);
    if (code !== null && isGoneCode(code)) return { kind: "refused", code };
    throw error;
  }
}

const nextCursorOf = (answer: JobsAnswer): string | undefined =>
  answer.kind === "refused" ? undefined : (answer.page.nextCursor ?? undefined);

/** A refused page takes the pages before it out of memory too; a later read starts at page one. */
function keepAllowed(held: unknown, read: unknown): unknown {
  const { pages } = read as InfiniteData<JobsAnswer>;
  const refused = pages.find((answer) => answer.kind === "refused");
  return replaceEqualDeep(held, refused ? { pages: [refused], pageParams: [undefined] } : read);
}

/** How the list's query reads its pages and what it keeps of them. */
export const jobsPaging = {
  initialPageParam: undefined as string | undefined,
  getNextPageParam: nextCursorOf,
  // Runs on every answer before it is kept.
  structuralSharing: keepAllowed,
};

/**
 * The rows that stay while other filters load (B557): only of the same rights, business, time zone and
 * day (`sameKey`, the key without its filters), never a refusal and never an empty answer. `hadAnswer`
 * says if the last view had one: TanStack Query skips a failed one and offers the rows before it.
 * Make a new one per render: TanStack Query doesn't ask the same function again under a new key.
 */
export const keepRows =
  (sameKey: QueryKey, hadAnswer: () => boolean) =>
  <T extends { pages: JobsAnswer[] }>(
    previous: T | undefined,
    query: { queryKey: QueryKey } | undefined,
  ): T | undefined => {
    if (!previous || !query || !hadAnswer()) return undefined;
    if (hashKey(query.queryKey.slice(0, -1)) !== hashKey(sameKey)) return undefined;
    const isRefused = previous.pages.some((answer) => answer.kind === "refused");
    const hasRows = previous.pages.some(
      (answer) => answer.kind !== "refused" && answer.page.items.length > 0,
    );
    return hasRows && !isRefused ? previous : undefined;
  };

/** The pages read so far as one. One refused page refuses them all. */
export function jobsRead(answers: readonly JobsAnswer[]) {
  const table: JobsTablePage[] = [];
  const own: JobSearchPage[] = [];
  for (const answer of answers) {
    if (answer.kind === "refused") return { refused: answer.code };
    if (answer.kind === "table") table.push(answer.page);
    else own.push(answer.page);
  }
  const [first] = own;
  return {
    table: onePage(table),
    own: first && { ...first, items: own.flatMap((page) => page.items) },
  };
}
