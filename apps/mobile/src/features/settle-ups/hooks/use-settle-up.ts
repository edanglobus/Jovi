// One settle-up and its Export button.
import { codeOf, isRefused, orRefused } from "@jovi/shared";
import { useMutation, useQuery } from "@tanstack/react-query";
import { api, isOffline, valueOrThrow } from "../../auth";
import { listStaleTime, shareDeviceNow } from "../../shell";
import { askSettleUp, runSettleUpExport, settleUpExportState, settleUpsState } from "../settle-ups";

export function useSettleUp(businessId: string, settlementId: string) {
  const one = useQuery({
    queryKey: ["settleUp", businessId, settlementId],
    // A refusal is the answer, so it takes the settle-up and its Export away (B731).
    queryFn: () =>
      orRefused(async () => valueOrThrow(await askSettleUp(api.call, businessId, settlementId))),
    staleTime: listStaleTime,
  });
  const detail = isRefused(one.data) ? undefined : one.data;
  const run = useMutation({
    mutationFn: async () => {
      if (!detail) return;
      // Before the API call: an answer that lands after this person left shares nothing.
      const device = shareDeviceNow();
      await runSettleUpExport(
        async (route, input) => valueOrThrow(await api.call(route, input)),
        detail,
        businessId,
        device,
      );
    },
  });
  return {
    detail,
    state: settleUpsState({
      items: one.data && (isRefused(one.data) ? one.data : [one.data]),
      isPending: one.isPending,
      errorCode: codeOf(one.error),
      offline: isOffline(one.error),
    }),
    retry: () => void one.refetch(),
    exportState: settleUpExportState({
      isPending: run.isPending,
      // A non-ApiFailure throw (file write, share sheet) still shows "failed", not idle.
      errorCode: run.error ? (codeOf(run.error) ?? "internal_error") : null,
      offline: isOffline(run.error),
    }),
    runExport: () => run.mutate(),
  };
}
