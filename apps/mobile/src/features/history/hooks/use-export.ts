// Export button: up to EXPORT_INSTANT_MAX_JOBS listed jobs go to exportJobs and the share sheet
// (shell's shareDeviceNow); more are queued and the building sheet shows (B302). The queue id is
// kept for Try again, so a retry queues nothing twice.
import { codeOf, exportJobs, type JobSearchPage, queueJobsExport } from "@jovi/shared";
import { useMutation } from "@tanstack/react-query";
import { randomUUID } from "expo-crypto";
import { useRef, useState } from "react";
import { api, isOffline, valueOrThrow } from "../../auth";
import { shareDeviceNow } from "../../shell";
import {
  type ExportState,
  exportState,
  type HistoryContext,
  type HistoryFilters,
  queueExportId,
  runExportPress,
  totalJobs,
} from "../history";

interface Press {
  ctx: HistoryContext;
  filters: HistoryFilters;
  totals: JobSearchPage["totals"];
  /** Try again after a failure keeps the queue id; a new press makes a new one. */
  press: "new" | "tryAgain";
}

export function useExport() {
  const keptId = useRef<string | null>(null);
  const [building, setBuilding] = useState<{ month: string; jobs: number } | null>(null);
  const run = useMutation({
    mutationFn: async ({ ctx, filters, totals, press }: Press) => {
      // Before the API call: an answer that lands after this person left shares nothing.
      const device = shareDeviceNow();
      const id = queueExportId(press, keptId.current, randomUUID);
      keptId.current = id;
      return runExportPress({
        totals,
        id,
        ctx,
        filters,
        exportJobs: async (body) => valueOrThrow(await api.call(exportJobs, { body })),
        queueExport: async (body) => valueOrThrow(await api.call(queueJobsExport, { body })).export,
        device,
      });
    },
    onSuccess: (shown, { ctx, totals }) => {
      if (shown === "building") setBuilding({ month: ctx.month, jobs: totalJobs(totals) });
    },
  });
  const errorCode = run.error ? (codeOf(run.error) ?? "internal_error") : null;
  const state: ExportState = exportState({
    isPending: run.isPending,
    errorCode,
    offline: isOffline(run.error),
    building: building !== null,
  });
  /** OK on the building sheet: back to Month detail, filters kept. */
  const closeBuilding = () => {
    setBuilding(null);
    run.reset();
  };
  return { run, state, errorCode, building, closeBuilding };
}
