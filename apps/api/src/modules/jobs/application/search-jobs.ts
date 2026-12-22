// The job list with search and filters (F10, B24). The database decides who sees which job.
// Spec: agent-os/specs/2026-12-14-2130-search-filters
import { err, type JobSearch, type JobSearchPage, ok, type Result } from "@jovi/shared";
import { decodeCursor, pageOfRows } from "../../../platform/cursor";
import { filterValues } from "./filter-values";
import type { JobSearchRepo } from "./ports";

export const searchJobs =
  ({ searches }: { searches: JobSearchRepo }) =>
  async (userId: string, input: JobSearch): Promise<Result<JobSearchPage, "bad_cursor">> => {
    const after = input.cursor === undefined ? null : decodeCursor(input.cursor);
    if (input.cursor !== undefined && after === null) return err("bad_cursor");
    // One row more than asked tells whether another page follows.
    const found = await searches.search(userId, {
      businessId: input.businessId ?? null,
      ...filterValues(input),
      after,
      rows: input.limit + 1,
    });
    const page = pageOfRows(
      found.items.map(({ at, item }) => ({ at, id: item.id, value: item })),
      input.limit,
    );
    return ok({ ...page, totals: found.totals });
  };
