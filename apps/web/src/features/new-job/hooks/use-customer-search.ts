// The latest customers and the ones who fit what is typed (B859). Rules: shared's new-job-customer.ts.
import { type CustomerAsk, customerAsk, customerMatches, type TypedCustomer } from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import { useSettled } from "../../ui";
import { customerMatchesQuery, latestCustomersQuery } from "../api";

const NOBODY = { by: null, shown: [], more: 0, isNobody: false } as const;

export function useCustomerSearch({
  businessId,
  canLookup,
  typed,
}: {
  businessId: string;
  canLookup: boolean;
  /** null: the customer is known. */
  typed: TypedCustomer | null;
}) {
  const wanted: CustomerAsk | null = canLookup && typed ? customerAsk(typed) : null;
  // Only the answer to what is typed now: an old one would offer someone else.
  const isSettled = useSettled(wanted?.q ?? null) === (wanted?.q ?? null);
  const latest = useQuery({
    ...latestCustomersQuery(businessId),
    enabled: canLookup && businessId !== "",
  });
  const found = useQuery(customerMatchesQuery(businessId, isSettled ? wanted : null));
  const matches =
    typed && wanted && isSettled && found.data && !found.isError
      ? customerMatches(found.data, typed, wanted.by)
      : null;
  return {
    // A refusal keeps the last answer in memory: it must not be shown.
    latest: canLookup && !latest.isError ? (latest.data ?? []) : [],
    matches: matches
      ? { by: wanted?.by ?? null, ...matches, isNobody: matches.shown.length === 0 }
      : NOBODY,
    error: latest.error ?? found.error,
  };
}
