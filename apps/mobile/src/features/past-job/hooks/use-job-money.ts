// A done job's money for the Money card (B316). Rules and words in ../past-job.ts.
import { useQuery } from "@tanstack/react-query";
import { api } from "../../auth";
import { jobMoneyQuery, moneyCard } from "../past-job";

export function useJobMoney(businessId: string, jobId: string) {
  const query = useQuery(jobMoneyQuery(api, { jobId, businessId }));
  return {
    card: moneyCard({ isPending: query.isPending, isError: query.isError, data: query.data }),
    retry: () => void query.refetch(),
    /** B319: null while loading or failed, so the close line reads "Closed". */
    receiptSentAt: query.data?.receiptSentAt ?? null,
  };
}
