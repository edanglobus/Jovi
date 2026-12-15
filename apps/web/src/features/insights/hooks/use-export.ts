// Export to Excel, shared by This month (B106) and History (B211): ask, download, then the banner.
import type { JobFilters } from "@jovi/shared";
import { useMutation } from "@tanstack/react-query";
import { useEffect } from "react";
import { codeOf } from "../../../api-failure";
import { readExport } from "../api";
import { downloadFile } from "../download";
import { exportBanner } from "../insights";

/** What to export and how to name the file once the job count is known. */
export type ExportAsk = { body: JobFilters; fileName: (jobs: number) => string };

/** One run at a time; off while offline or with nothing to ask. */
export function useExport(businessId: string | null, online: boolean, ask: ExportAsk | null) {
  const run = useMutation({
    mutationFn: async (asked: ExportAsk) => {
      const answer = await readExport(asked.body);
      downloadFile(document, {
        name: asked.fileName(answer.jobs),
        mimeType: answer.mimeType,
        base64: answer.fileBase64,
      });
      return answer;
    },
  });
  // A new business drops the last run, so B never shows or retries A's export (businessId is
  // read only to rerun this on change).
  const { reset } = run;
  useEffect(() => {
    if (businessId !== undefined) reset();
  }, [businessId, reset]);
  // Until the reset lands, a run for another business counts as none.
  const last = run.variables?.body.businessId === businessId ? run : null;
  const errorCode = last?.error ? (codeOf(last.error) ?? "internal") : null;
  return {
    exporting: run.isPending,
    canExport: online && ask !== null && !run.isPending,
    banner:
      !last || last.isIdle
        ? null
        : exportBanner({ answer: last.data, errorCode }, businessId ?? ""),
    onExport: () => {
      if (ask && online && !run.isPending) run.mutate(ask);
    },
    onRetryExport: () => {
      if (last?.variables && !run.isPending) run.mutate(last.variables);
    },
    reset,
  };
}
