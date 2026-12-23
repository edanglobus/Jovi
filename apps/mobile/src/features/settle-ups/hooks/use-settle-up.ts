// One settle-up and its Export button.
import { codeOf } from "@jovi/shared";
import { useMutation, useQuery } from "@tanstack/react-query";
import { api, isOffline, valueOrThrow } from "../../auth";
import { shareDeviceNow } from "../../shell";
import { askSettleUp, runSettleUpExport, settleUpExportState, settleUpsState } from "../settle-ups";

export function useSettleUp(businessId: string, settlementId: string) {
  const one = useQuery({
    queryKey: ["settleUp", businessId, settlementId],
    queryFn: async () => valueOrThrow(await askSettleUp(api.call, businessId, settlementId)),
  });
  const run = useMutation({
    mutationFn: async () => {
      if (!one.data) return;
      // Before the API call: an answer that lands after this person left shares nothing.
      const device = shareDeviceNow();
      await runSettleUpExport(
        async (route, input) => valueOrThrow(await api.call(route, input)),
        one.data,
        businessId,
        device,
      );
    },
  });
  return {
    detail: one.data,
    state: settleUpsState({
      items: one.data ? [one.data] : undefined,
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
