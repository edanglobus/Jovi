// One month of the business in numbers and its Excel export. Asked again on window focus and on
// Try again (TanStack Query); no polling.
import { type MonthInsights, monthChoices } from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { codeOf } from "../../../api-failure";
import { useBusinesses } from "../../auth";
import { useOnline, viewAllBusiness } from "../../ui";
import { readMonth } from "../api";
import {
  exportBody,
  exportFileName,
  insightsQuery,
  insightsSearch,
  insightsState,
  isEmptyMonth,
  mayExport,
} from "../insights";
import { useBreakdowns } from "./use-breakdowns";
import { type ExportAsk, useExport } from "./use-export";
import { useTechPay } from "./use-tech-pay";

/** The shown month's export ask; null until a month is held. */
const monthExport = (
  businessId: string | null,
  month: MonthInsights | undefined,
): ExportAsk | null =>
  businessId && month
    ? {
        body: exportBody(businessId, month),
        fileName: (jobs) => exportFileName(month.month, jobs),
      }
    : null;

/**
 * A new business starts clean: menu shut, no month. Compares the last id that was not none, so the
 * first id and a brief none (A, none, A) keep the URL's month (B212, B216).
 */
function useBusinessReset(
  businessId: string | null,
  urlMonth: string | null,
  navigate: ReturnType<typeof useNavigate>,
) {
  const [menuOpen, setMenuOpen] = useState(false);
  // A's month in the URL, dropped for the new business until the URL change lands (B212).
  const [dropMonth, setDropMonth] = useState(false);
  const [shownBusiness, setShownBusiness] = useState(businessId);
  if (businessId !== null && shownBusiness !== businessId) {
    setShownBusiness(businessId);
    if (shownBusiness !== null) {
      setMenuOpen(false);
      if (urlMonth !== null) setDropMonth(true);
    }
  }
  if (dropMonth && urlMonth === null) setDropMonth(false);
  // Replace: A's month under B is not a page the owner chose, so Back skips it.
  useEffect(() => {
    if (dropMonth) void navigate({ to: "/insights", search: {}, replace: true });
  }, [dropMonth, navigate]);
  return {
    // Counts as none in render, so B is never asked with A's month.
    picked: dropMonth ? null : urlMonth,
    menuOpen,
    setMenuOpen,
    /** A pick: menu shut, the picked month is the owner's choice. */
    keepPick: () => {
      setMenuOpen(false);
      setDropMonth(false);
    },
  };
}

export function useInsights() {
  const businesses = useBusinesses();
  const businessId = viewAllBusiness(businesses, "analytics.view_all");
  const online = useOnline();
  const navigate = useNavigate();
  // The month from the URL search (B189); null: the business's current month, as the API answers.
  const urlMonth =
    insightsSearch(useSearch({ strict: false }) as Record<string, unknown>).month ?? null;
  const { picked, menuOpen, setMenuOpen, keepPick } = useBusinessReset(
    businessId,
    urlMonth,
    navigate,
  );

  // The business's current month: the menu starts there, whatever month is shown.
  const current = useQuery({
    queryKey: ["insights", "month", businessId, null],
    queryFn: () => readMonth(insightsQuery(businessId as string, null)),
    enabled: businessId !== null,
    staleTime: 0,
  });
  const chosen = useQuery({
    queryKey: ["insights", "month", businessId, picked],
    queryFn: () => readMonth(insightsQuery(businessId as string, picked)),
    enabled: businessId !== null && picked !== null,
    staleTime: 0,
  });
  const query = picked === null ? current : chosen;
  const month = query.data;

  const exporter = useExport(businessId, online, monthExport(businessId, month));

  const errorCode = query.error ? (codeOf(query.error) ?? "internal") : null;
  const state = insightsState(businessId, {
    isPending: query.isPending,
    hasData: month !== undefined,
    isEmpty: month !== undefined && isEmptyMonth(month),
    errorCode,
    online,
  });
  const breakdowns = useBreakdowns(businessId, picked, state);
  const techPay = useTechPay(businessId, picked, state, online, businesses);
  return {
    month: state === "error" ? undefined : month,
    state,
    choices: current.data ? monthChoices(current.data.month) : [],
    menuOpen,
    showExport: mayExport(businesses, businessId),
    ...exporter,
    ...breakdowns,
    ...techPay,
    onMenu: (open: boolean) => setMenuOpen(open),
    onPick: (value: string) => {
      keepPick();
      void navigate({ to: "/insights", search: { month: value } });
      exporter.reset();
    },
    onRetry: () => {
      void query.refetch();
    },
  };
}
