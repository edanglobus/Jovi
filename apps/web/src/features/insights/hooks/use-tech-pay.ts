// The month's tech pay and its Excel file (B235), asked beside the month's numbers with the same
// business and month. A new business or month is a new ask, so the old lines are never kept.
import type { BusinessActions } from "@jovi/shared";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { codeOf } from "../../../api-failure";
import { readTechPay, readTechPayExport } from "../api";
import { breakdownsView } from "../breakdowns";
import { downloadFile } from "../download";
import { type InsightsState, insightsQuery } from "../insights";
import { mayExportTechPay, techPayBanner, techPayFileName } from "../tech-pay";

type Ask = { businessId: string; month: string };

/** Export payroll: one run at a time; its banner shows only for the business and month in view. */
function useTechPayExport(businessId: string | null, month: string | null) {
  const run = useMutation({
    mutationKey: ["insights", "tech-pay-export", businessId],
    mutationFn: async (ask: Ask) => {
      const answer = await readTechPayExport(ask);
      downloadFile(document, {
        name: techPayFileName(answer.month),
        mimeType: answer.mimeType,
        base64: answer.fileBase64,
      });
      return answer;
    },
  });
  // Runs that started before this business came into view never show (set during render, so the
  // first frame on a new business has no old banner).
  const [view, setView] = useState({ businessId, since: 0 });
  if (view.businessId !== businessId) setView({ businessId, since: Date.now() });
  const asked = run.variables;
  const mine =
    asked !== undefined &&
    asked.businessId === businessId &&
    view.businessId === businessId &&
    run.submittedAt >= view.since;
  const shown = mine && asked.month === month;
  return {
    exporting: mine && run.isPending,
    banner: shown ? techPayBanner({ answer: run.data, failed: run.isError }) : null,
    start: (ask: Ask) => run.mutate(ask),
    retry: () => {
      if (asked && mine && !run.isPending) run.mutate(asked);
    },
  };
}

export function useTechPay(
  businessId: string | null,
  month: string | null,
  page: InsightsState,
  online: boolean,
  businesses: BusinessActions,
) {
  const query = useQuery({
    queryKey: ["insights", "tech-pay", businessId, month],
    queryFn: () => readTechPay(insightsQuery(businessId as string, month)),
    enabled: businessId !== null,
    staleTime: 0,
  });
  const errorCode = query.error ? (codeOf(query.error) ?? "internal") : null;
  const view = breakdownsView(page, {
    isPending: query.isPending,
    hasData: query.data !== undefined,
    errorCode,
  });
  const pay = view === "ready" ? query.data : undefined;
  const exporter = useTechPayExport(businessId, pay?.month ?? null);
  const canExport = online && pay !== undefined && pay.techs.length > 0 && !exporter.exporting;
  return {
    techPay: pay,
    techPayView: view,
    showTechPayExport: mayExportTechPay(businesses, businessId),
    techPayExporting: exporter.exporting,
    canExportTechPay: canExport,
    techPayBanner: exporter.banner,
    onRetryTechPay: () => {
      void query.refetch();
    },
    onExportTechPay: () => {
      if (canExport && businessId) exporter.start({ businessId, month: pay.month });
    },
    onRetryTechPayExport: exporter.retry,
  };
}

export type TechPayProps = Partial<ReturnType<typeof useTechPay>>;
