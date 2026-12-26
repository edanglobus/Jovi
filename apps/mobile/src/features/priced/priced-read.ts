// What the reads of both pages share. A 403 or 404 is the answer null, never the query's error: TanStack
// Query keeps the last data under an error, so names and notes would come back.
import {
  type ApiClient,
  type ApiResult,
  getCustomer,
  isGoneCode,
  valueOrThrow,
} from "@jovi/shared";

/** Read again each time, and gone from memory with the page. */
export const FRESH = { staleTime: 0, gcTime: 0 } as const;

/** What is `held` of an answer; null when the API refuses it. */
export const orNull = <T, Held>(answer: ApiResult<T>, held: (value: T) => Held): Held | null =>
  !answer.ok && isGoneCode(answer.error.code) ? null : held(valueOrThrow(answer));

/** The customer's email; null: none, or not theirs to see. */
export const readEmail = (call: ApiClient["call"], businessId: string, customerId: string) =>
  call(getCustomer, { params: { customerId }, query: { businessId } }).then((answer) =>
    orNull(answer, ({ customer }) => customer.email),
  );
