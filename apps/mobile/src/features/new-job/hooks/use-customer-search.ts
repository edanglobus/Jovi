// The latest customers and the ones who fit what is typed. Rules: ../customer-search.ts and shared's
// new-job-customer.ts.
import { type CustomerAsk, customerAsk, customerMatches, type TypedCustomer } from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { api } from "../../auth";
import { customerMatchesOptions, latestCustomersOptions } from "../customer-search";
import { settleAfter } from "../free-at";

/** Asked once the typing rests. */
const SETTLE_MS = 250;

const NOBODY = { by: null, shown: [], more: 0, isNobody: false } as const;

export function useCustomerSearch({
  businessId,
  canSeeCustomers,
  typed,
}: {
  businessId: string;
  canSeeCustomers: boolean;
  /** null: the customer is known, or the draft loads. */
  typed: TypedCustomer | null;
}) {
  const wanted = typed && customerAsk(typed);
  const [asked, setAsked] = useState<CustomerAsk | null>(null);
  const { q = null, by = null } = wanted ?? {};
  useEffect(
    () => settleAfter(q === null ? 0 : SETTLE_MS, () => setAsked(q && by ? { q, by } : null)),
    [q, by],
  );
  const latest = useQuery(latestCustomersOptions({ api, businessId, canSeeCustomers }));
  // Only the answer to what is typed now: an old one would offer someone else.
  const isSame = asked !== null && asked.q === q;
  const found = useQuery(
    customerMatchesOptions({ api, businessId, canSeeCustomers, asked: isSame ? asked : null }),
  );
  const isShown = canSeeCustomers && isSame && typed !== null && found.data !== undefined;
  const matches = isShown ? customerMatches(found.data, typed, asked.by) : null;
  return {
    /** Who fits is on its way. */
    isSearching: canSeeCustomers && q !== null && (!isSame || found.isFetching),
    /** Their room is kept until they are read. */
    isLatestLoading: canSeeCustomers && latest.isLoading,
    latest: canSeeCustomers ? (latest.data ?? []) : [],
    matches: matches
      ? { by: asked?.by ?? null, ...matches, isNobody: matches.shown.length === 0 }
      : NOBODY,
  };
}
