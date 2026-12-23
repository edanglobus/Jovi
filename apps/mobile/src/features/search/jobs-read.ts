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
import type { jobsAsk } from "./jobs-tab";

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

export const nextCursorOf = (answer: JobsAnswer): string | undefined =>
  answer.kind === "refused" ? undefined : (answer.page.nextCursor ?? undefined);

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
