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
import { decodeCursor, pageOfRows } from "../../../platform/cursor";
import type { CustomersRepo } from "./ports";

/** Digits of the search text when there are enough to match a phone, else null. */
const phoneDigits = (term: string) => {
  const digits = term.replace(/\D/g, "");
  return digits.length >= PHONE_SEARCH_MIN_DIGITS ? digits : null;
};

export const searchCustomers =
  ({ customers }: { customers: CustomersRepo }) =>
  async (
    userId: string,
    input: CustomerSearch,
  ): Promise<Result<CustomerSearchPage, "bad_cursor">> => {
    const after = input.cursor === undefined ? null : decodeCursor(input.cursor);
    if (input.cursor !== undefined && after === null) return err("bad_cursor");
    // One row more than asked tells whether another page follows.
    const found = await customers.search(userId, {
      businessId: input.businessId ?? null,
      term: input.q ?? null,
      digits: input.q === undefined ? null : phoneDigits(input.q),
      after,
      rows: input.limit + 1,
      byLastJob: input.order === "last_job",
    });
    const page = pageOfRows(
      found.items.map(({ at, item }) => ({ at, id: item.id, value: item })),
      input.limit,
    );
    return ok({ ...page, total: found.total });
  };
