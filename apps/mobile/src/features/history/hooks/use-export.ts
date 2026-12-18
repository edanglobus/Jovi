// Export button: the screen's filters go to exportJobs, the file goes to the cache and the
// system share sheet (shell's shareDevice).
import { exportJobs } from "@jovi/shared";
import { useMutation } from "@tanstack/react-query";
import { ApiFailure, api, isOffline, valueOrThrow } from "../../auth";
import { shareDevice } from "../../shell";
import {
  type ExportState,
  exportRequest,
  exportState,
  type HistoryContext,
  type HistoryFilters,
  runExport,
} from "../history";

export function useExport() {
  const run = useMutation({
    mutationFn: async ({ ctx, filters }: { ctx: HistoryContext; filters: HistoryFilters }) => {
      await runExport(
        async () => valueOrThrow(await api.call(exportJobs, { body: exportRequest(ctx, filters) })),
        ctx.month,
        shareDevice,
      );
    },
  });
  const state: ExportState = exportState({
    isPending: run.isPending,
    errorCode: run.error
      ? run.error instanceof ApiFailure
        ? run.error.code
        : "internal_error"
      : null,
    offline: isOffline(run.error),
  });
  return { run, state };
}
