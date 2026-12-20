// The job list with search and filters (F10, B24). The database decides who sees which job.
// Spec: agent-os/specs/2026-12-14-2130-search-filters
import { err, type JobSearch, type JobSearchPage, ok, type Result } from "@jovi/shared";
import { decodeCursor, pageOfRows } from "../../../platform/cursor";
import type { JobSearchRepo } from "./ports";

/** The database takes null for a filter left out. */
const orNull = <T>(value: T | undefined): T | null => value ?? null;

export const searchJobs =
  ({ searches }: { searches: JobSearchRepo }) =>
  async (userId: string, input: JobSearch): Promise<Result<JobSearchPage, "bad_cursor">> => {
    const after = input.cursor === undefined ? null : decodeCursor(input.cursor);
    if (input.cursor !== undefined && after === null) return err("bad_cursor");
    // One row more than asked tells whether another page follows.
    const found = await searches.search(userId, {
      businessId: orNull(input.businessId),
      term: orNull(input.q),
      statuses: orNull(input.statuses),
      techIds: orNull(input.techIds),
      jobTypeIds: orNull(input.jobTypeIds),
      customerId: orNull(input.customerId),
      paymentMethods: orNull(input.paymentMethods),
      minAmountCents: orNull(input.minAmountCents),
      maxAmountCents: orNull(input.maxAmountCents),
      from: orNull(input.from),
      to: orNull(input.to),
      leadSources: orNull(input.leadSources),
      weekdays: orNull(input.weekdays),
      hours: orNull(input.hours),
      doneFrom: orNull(input.doneFrom),
      doneTo: orNull(input.doneTo),
      after,
      rows: input.limit + 1,
    });
    const page = pageOfRows(
      found.items.map(({ at, item }) => ({ at, id: item.id, value: item })),
      input.limit,
    );
    return ok({ ...page, totals: found.totals });
  };
