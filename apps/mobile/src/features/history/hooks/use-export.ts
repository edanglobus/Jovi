// Export button: the screen's filters go to exportJobs, the file goes to the cache and the
// system share sheet (needs a dev client built with expo-file-system and expo-sharing).
import { exportJobs } from "@jovi/shared";
import { useMutation } from "@tanstack/react-query";
import { File, Paths } from "expo-file-system";
import { shareAsync } from "expo-sharing";
import { ApiFailure, api, isOffline, valueOrThrow } from "../../auth";
import {
  type ExportState,
  exportRequest,
  exportState,
  type HistoryContext,
  type HistoryFilters,
  type ShareDevice,
  shareExport,
} from "../history";

const device: ShareDevice = {
  async writeFile(name, base64) {
    const file = new File(Paths.cache, name);
    await file.write(base64, { encoding: "base64" });
    return file.uri;
  },
  share: (uri, mimeType) => shareAsync(uri, { mimeType }),
};

export function useExport() {
  const run = useMutation({
    mutationFn: async ({ ctx, filters }: { ctx: HistoryContext; filters: HistoryFilters }) => {
      const answer = valueOrThrow(
        await api.call(exportJobs, { body: exportRequest(ctx, filters) }),
      );
      await shareExport(answer, ctx.month, device);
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
