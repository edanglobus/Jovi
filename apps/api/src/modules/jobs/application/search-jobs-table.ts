// The owner's Jobs table: what needs you first, then by day. The database holds the rules.
// Spec: agent-os/specs/2026-12-22-1800-jobs-table-api
import {
  err,
  type JobsTablePage,
  type JobsTableSearch,
  MAX_ESTIMATES_COUNTED,
  ok,
  type Result,
} from "@jovi/shared";
import { z } from "zod";
import { cursorTime, decodeCursorValue, encodeCursorValue } from "../../../platform/cursor";
import { filterValues } from "./filter-values";
import { phoneToCall } from "./own-phone";
import type { JobsTableRepo } from "./ports";

/** The last row shown and the moment of page one, so no job turns late between pages. */
const cursorShape = z
  .tuple([cursorTime, z.int().min(0).max(5), z.int32().min(0), cursorTime, z.uuid()])
  .transform(([moment, place, daysAgo, start, id]) => ({ moment, place, daysAgo, start, id }));

export const searchJobsTable =
  ({ tables }: { tables: JobsTableRepo }) =>
  async (userId: string, input: JobsTableSearch): Promise<Result<JobsTablePage, "bad_cursor">> => {
    const after = input.cursor === undefined ? null : decodeCursorValue(input.cursor, cursorShape);
    if (input.cursor !== undefined && after === null) return err("bad_cursor");
    // One row more than asked tells whether another page follows.
    const { items, groups, moment, ...rest } = await tables.read(userId, {
      ...filterValues(input),
      businessId: input.businessId,
      number: input.number ?? null,
      needsYou: input.needsYou ?? false,
      withUnpaid: input.withUnpaid ?? false,
      // As many as the Insights card counts, so both name the same jobs.
      waitingOfLast: input.estimateWaiting ? MAX_ESTIMATES_COUNTED : null,
      after,
      rows: input.limit + 1,
    });
    const shown = items.slice(0, input.limit);
    const days = new Set(shown.map(({ item }) => (item.needsYou ? null : item.day)));
    const last = items.length > input.limit ? shown.at(-1)?.at : undefined;
    return ok({
      ...rest,
      items: shown.map(({ item }) => ({
        ...item,
        techPhone: phoneToCall(userId, item.techId, item.techPhone),
      })),
      // The extra row may bring a group of its own.
      groups: groups.filter((group) => days.has(group.day)),
      nextCursor: last
        ? encodeCursorValue([moment, last.place, last.daysAgo, last.start, last.id])
        : null,
    });
  };
