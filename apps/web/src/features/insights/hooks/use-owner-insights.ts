// Insights and one tech's page (B460): the month from the URL, the numbers and the Excel export.
// Asked again on window focus and on Try again (TanStack Query); no polling.
import { codeOf, isUuid, monthChoices, type OwnerInsights } from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useBusinesses } from "../../auth";
import { useOnline, viewAllBusiness } from "../../ui";
import { readOwnerInsights } from "../api";
import {
  exportBody,
  exportFileName,
  insightsQuery,
  insightsSearch,
  insightsState,
  mayExport,
} from "../insights";
import { hasNoJobs, monthSteps } from "../owner";
import { type ExportAsk, useExport } from "./use-export";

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

/**
 * A new business starts clean: menu shut, no month, and never on the first one's tech. Compares the
 * last id that was not none, so the first id and a brief none (A, none, A) keep the URL (B212, B216).
 */
function useBusinessReset(
  businessId: string | null,
  urlMonth: string | null,
  techId: string | null,
) {
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  // A's month or tech is in the URL, dropped for the new business until the URL change lands (B212).
  const [leaving, setLeaving] = useState(false);
  const [shownBusiness, setShownBusiness] = useState(businessId);
  const isOfOne = urlMonth !== null || techId !== null;
  if (businessId !== null && shownBusiness !== businessId) {
    setShownBusiness(businessId);
    if (shownBusiness !== null) {
      setMenuOpen(false);
      if (isOfOne) setLeaving(true);
    }
  }
  if (leaving && !isOfOne) setLeaving(false);
  // Replace: A's month under B is not a page the owner chose, so Back skips it.
  useEffect(() => {
    if (leaving) void navigate({ to: "/insights", search: {}, replace: true });
  }, [leaving, navigate]);
  return {
    leaving,
    menuOpen,
    setMenuOpen,
    /** A pick: menu shut, the picked month is the owner's choice. */
    pick: (month: string) => {
      setMenuOpen(false);
      setLeaving(false);
      const search = { month };
      if (techId === null) void navigate({ to: "/insights", search });
      else void navigate({ to: "/insights/techs/$techId", params: { techId }, search });
    },
  };
}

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
  // The month from the URL search (B189); null: the business's current month, as the API answers.
  const urlMonth =
    insightsSearch(useSearch({ strict: false }) as Record<string, unknown>).month ?? null;
  const { leaving, menuOpen, setMenuOpen, pick } = useBusinessReset(businessId, urlMonth, techId);
  // Counts as none in render, so B is never asked with A's month.
  const picked = leaving ? null : urlMonth;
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
  const choices = current.data ? monthChoices(current.data.month) : [];
  const shownMonth = insights?.month ?? picked;
  const steps = monthSteps(shownMonth, choices);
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
    month: {
      shown: shownMonth,
      choices,
      ...steps,
      open: menuOpen,
      onOpen: (open: boolean) => setMenuOpen(open),
      onPick,
    },
    onRetry: () => {
      void query.refetch();
    },
  };
}

export type OwnerPage = ReturnType<typeof useOwnerInsights>;
