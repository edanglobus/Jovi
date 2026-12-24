// Insights and one tech's page (B460): the month from the URL, the numbers and the Excel export.
// Asked again on window focus and on Try again (TanStack Query); no polling.
import { codeOf, isUuid, type OwnerInsights } from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import { useBusinesses } from "../../auth";
import { useOnline, viewAllBusiness } from "../../ui";
import { readOwnerInsights } from "../api";
import { exportBody, exportFileName, insightsQuery, insightsState, mayExport } from "../insights";
import { hasNoJobs } from "../owner";
import { type ExportAsk, useExport } from "./use-export";
import { useUrlMonth } from "./use-url-month";

/** The shown month's export ask; null until a month is held. */
const monthExport = (
  businessId: string | null,
  insights: OwnerInsights | undefined,
  techId: string | null,
): ExportAsk | null =>
  businessId && insights
    ? {
        body: exportBody(businessId, insights, techId),
        fileName: (jobs) => exportFileName(insights.month, jobs),
      }
    : null;

/** The month's answer, and the current month's: the menu starts there, whatever month is shown. */
function useMonths(
  businessId: string | null,
  techId: string | null,
  picked: string | null,
  on: boolean,
) {
  const ask = (month: string | null) => ({
    queryKey: ["insights", "owner", businessId, techId, month],
    queryFn: () =>
      readOwnerInsights({
        ...insightsQuery(businessId as string, month),
        ...(techId !== null && { techId }),
      }),
    staleTime: 0,
  });
  const current = useQuery({ ...ask(null), enabled: on });
  const chosen = useQuery({ ...ask(picked), enabled: on && picked !== null });
  return { current, query: picked === null ? current : chosen };
}

/** `techId` null: the whole business. A `techId` that is no id is never asked: not found. */
export function useOwnerInsights(techId: string | null) {
  const businesses = useBusinesses();
  const businessId = viewAllBusiness(businesses, "analytics.view_all");
  const online = useOnline();
  const { leaving, picked, pick, menu } = useUrlMonth(businessId, "/insights", techId);
  const isTechId = techId === null || isUuid(techId);
  const { current, query } = useMonths(
    businessId,
    techId,
    picked,
    businessId !== null && isTechId && !(leaving && techId !== null),
  );
  const held = query.data;
  const errorCode = query.error ? (codeOf(query.error) ?? "internal") : null;
  const state = insightsState(businessId, {
    isPending: query.isPending,
    hasData: held !== undefined,
    isEmpty: held !== undefined && hasNoJobs(held),
    errorCode,
    online,
  });
  const insights = state === "error" ? undefined : held;
  // The shown answer, never a held one the owner may no longer see: then Export is off.
  const exporter = useExport(businessId, online, monthExport(businessId, insights, techId));
  const onPick = (month: string) => {
    pick(month);
    exporter.reset();
  };
  return {
    businesses,
    businessId,
    online,
    picked,
    insights,
    state,
    /** No tech of this business has this id. */
    isTechMissing:
      techId !== null && businessId !== null && (!isTechId || errorCode === "not_found"),
    showExport: mayExport(businesses, businessId),
    ...exporter,
    month: { ...menu(insights?.month ?? picked, current.data?.month), onPick },
    onRetry: () => {
      void query.refetch();
    },
  };
}

export type OwnerPage = ReturnType<typeof useOwnerInsights>;
