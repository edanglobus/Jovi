// One month of the business in numbers and its Excel export. Asked again on window focus and on
// Try again (TanStack Query); no polling.
import { type JobFilters, type MonthInsights, monthChoices } from "@jovi/shared";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { codeOf } from "../../../api-failure";
import { useBusinesses } from "../../auth";
import { useOnline, viewAllBusiness } from "../../ui";
import { readExport, readMonth } from "../api";
import { downloadFile } from "../download";
import {
  exportBanner,
  exportBody,
  exportFileName,
  insightsQuery,
  insightsState,
  isEmptyMonth,
  mayExport,
} from "../insights";
import { useBreakdowns } from "./use-breakdowns";

type ExportAsk = { body: JobFilters; month: string };

/** Export to Excel: ask, download, then the banner. One run at a time; off while offline. */
function useExport(businessId: string | null, month: MonthInsights | undefined, online: boolean) {
  const run = useMutation({
    mutationFn: async (ask: ExportAsk) => {
      const answer = await readExport(ask.body);
      downloadFile(document, {
        name: exportFileName(ask.month, answer.jobs),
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
  const ask =
    businessId && month ? { body: exportBody(businessId, month), month: month.month } : null;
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

export function useInsights() {
  const businesses = useBusinesses();
  const businessId = viewAllBusiness(businesses, "analytics.view_all");
  const online = useOnline();
  // null: the business's current month, as the API answers it.
  const [picked, setPicked] = useState<string | null>(null);
  const [current, setCurrent] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  // A new business starts clean, set during render so nothing asks B with A's month.
  const [shownBusiness, setShownBusiness] = useState(businessId);
  if (shownBusiness !== businessId) {
    setShownBusiness(businessId);
    setPicked(null);
    setCurrent(null);
    setMenuOpen(false);
  }

  const query = useQuery({
    queryKey: ["insights", "month", businessId, picked],
    queryFn: () => readMonth(insightsQuery(businessId as string, picked)),
    enabled: businessId !== null,
    staleTime: 0,
  });
  const month = query.data;
  // The menu starts at the business's current month, whatever month is shown.
  if (picked === null && month && current !== month.month) setCurrent(month.month);

  const exporter = useExport(businessId, month, online);

  const errorCode = query.error ? (codeOf(query.error) ?? "internal") : null;
  const state = insightsState(businessId, {
    isPending: query.isPending,
    hasData: month !== undefined,
    isEmpty: month !== undefined && isEmptyMonth(month),
    errorCode,
    online,
  });
  const breakdowns = useBreakdowns(businessId, picked, state);
  return {
    month: state === "error" ? undefined : month,
    state,
    choices: current ? monthChoices(current) : [],
    menuOpen,
    showExport: mayExport(businesses, businessId),
    ...exporter,
    ...breakdowns,
    onMenu: (open: boolean) => setMenuOpen(open),
    onPick: (value: string) => {
      setPicked(value);
      setMenuOpen(false);
      exporter.reset();
    },
    onRetry: () => {
      void query.refetch();
    },
  };
}
