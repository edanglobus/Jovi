// A done job's money for the Money card (B316). Rules and words in ../past-job.ts. A refusal is the read's
// answer (B713), so the amounts go and stay gone.
import { isRefused, orRefused, unlessRefused } from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import { api } from "../../auth";
import { jobMoneyQuery, moneyCard } from "../past-job";

/** toldCents: the price told on the phone, from the job itself. */
export function useJobMoney(businessId: string, jobId: string, toldCents: number | null) {
  const read = jobMoneyQuery(api, { jobId, businessId });
  const query = useQuery({ ...read, queryFn: () => orRefused(read.queryFn) });
  const data = unlessRefused(query.data);
  return {
    card: moneyCard(
      {
        isPending: query.isPending,
        isError: query.isError || isRefused(query.data),
        data,
      },
      toldCents,
    ),
    /** Null while loading or failed. */
    data: data ?? null,
    retry: () => void query.refetch(),
    /** B319: null while loading or failed, so the close line reads "Closed". */
    receiptSentAt: data?.receiptSentAt ?? null,
  };
}
