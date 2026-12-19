// One settle-up and its Export button.
import { useMutation, useQuery } from "@tanstack/react-query";
import { ApiFailure, api, isOffline, valueOrThrow } from "../../auth";
import { shareDevice } from "../../shell";
import { askSettleUp, runSettleUpExport, settleUpExportState, settleUpsState } from "../settle-ups";

const codeOf = (error: unknown) =>
  error ? (error instanceof ApiFailure ? error.code : "internal_error") : null;

export function useSettleUp(businessId: string, settlementId: string) {
  const one = useQuery({
    queryKey: ["settleUp", businessId, settlementId],
    queryFn: async () => valueOrThrow(await askSettleUp(api.call, businessId, settlementId)),
  });
  const run = useMutation({
    mutationFn: async () => {
      if (!one.data) return;
      await runSettleUpExport(
        async (route, input) => valueOrThrow(await api.call(route, input)),
        one.data,
        businessId,
        shareDevice,
      );
    },
  });
  return {
    detail: one.data,
    state: settleUpsState({
      items: one.data ? [one.data] : undefined,
      isPending: one.isPending,
      errorCode: one.error instanceof ApiFailure ? one.error.code : null,
      offline: isOffline(one.error),
    }),
    retry: () => void one.refetch(),
    exportState: settleUpExportState({
      isPending: run.isPending,
      errorCode: codeOf(run.error),
      offline: isOffline(run.error),
    }),
    runExport: () => run.mutate(),
  };
}
