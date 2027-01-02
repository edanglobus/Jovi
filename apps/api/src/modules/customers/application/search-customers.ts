// The customers list with search (F8, B25). The database decides who sees which customer.
// Spec: agent-os/specs/2026-12-15-0157-customer-history
import {
  type CustomerSearch,
  type CustomerSearchPage,
  err,
  ok,
  PHONE_SEARCH_MIN_DIGITS,
  type Result,
} from "@jovi/shared";
import { z } from "zod";
import { cursorTime, decodeCursorValue, encodeCursorValue } from "../../../platform/cursor";
import type { CustomerSearchRequest, CustomersRepo } from "./ports";

/** Digits of the search text when there are enough to match a phone, else null. */
const phoneDigits = (term: string) => {
  const digits = term.replace(/\D/g, "");
  return digits.length >= PHONE_SEARCH_MIN_DIGITS ? digits : null;
};

// Where a row stands, by the sort: a time, a name or a number. The cursor names its sort: a place of another sort
// would skip customers. Postgres text can't hold a NUL.
const byNumber = z.string().regex(/^-?\d{1,18}$/);
const byName = z
  .string()
  .max(300)
  .refine((name) => !name.includes("\u0000"));
const placeOf = (sort: CustomerSearchRequest["sort"]) => {
  if (sort === "saved" || sort === "last_job") return cursorTime;
  return sort === "name" ? byName : byNumber;
};

function readCursor(cursor: string, sort: CustomerSearchRequest["sort"]) {
  const read = decodeCursorValue(cursor, z.tuple([z.literal(sort), placeOf(sort), z.uuid()]));
  return read && { at: read[1], id: read[2] };
}

export const searchCustomers =
  ({ customers }: { customers: CustomersRepo }) =>
  async (
    userId: string,
    input: CustomerSearch,
  ): Promise<Result<CustomerSearchPage, "bad_cursor">> => {
    const sort = input.order ?? "saved";
    const after = input.cursor === undefined ? null : readCursor(input.cursor, sort);
    if (input.cursor !== undefined && after === null) return err("bad_cursor");
    // One row more than asked tells whether another page follows.
    const found = await customers.search(userId, {
      businessId: input.businessId ?? null,
      term: input.q ?? null,
      digits: input.q === undefined ? null : phoneDigits(input.q),
      after,
      rows: input.limit + 1,
      sort,
      filters: input.filters ?? null,
    });
    const shown = found.items.slice(0, input.limit);
    const last = shown.at(-1);
    const hasMore = found.items.length > input.limit;
    return ok({
      items: shown.map(({ item }) => item),
      nextCursor: hasMore && last ? encodeCursorValue([sort, last.at, last.item.id]) : null,
      total: found.total,
    });
  };
