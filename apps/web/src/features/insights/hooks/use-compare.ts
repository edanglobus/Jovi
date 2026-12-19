// Compare periods: the business's current month (the menus' anchor, This month's cached call)
// and one call per month shown. The months live in the URL search; picking one navigates.
import { monthChoices } from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { useState } from "react";
import { codeOf } from "../../../api-failure";
import { useBusinesses } from "../../auth";
import { useOnline, viewAllBusiness } from "../../ui";
import { readMonth } from "../api";
import {
  type CompareMonths,
  compareCards,
  compareExportAsk,
  compareMonths,
  compareState,
} from "../compare";
import { insightsQuery, mayExport } from "../insights";
import { useExport } from "./use-export";

// Two years, so last year's same month can be picked.
const MENU_MONTHS = 24;

export type CompareMenu = "a" | "b" | null;

/** One month call, keyed as This month's so its cache is shared. Off until the month is known. */
function useMonth(businessId: string | null, month: string | null, on = true) {
  const query = useQuery({
    queryKey: ["insights", "month", businessId, month],
    queryFn: () => readMonth(insightsQuery(businessId as string, month)),
    enabled: businessId !== null && on,
    staleTime: 0,
  });
  return {
    query,
    view: {
      isPending: query.isPending,
      hasData: query.data !== undefined,
      errorCode: query.error ? (codeOf(query.error) ?? "internal") : null,
    },
  };
}

export function useCompare() {
  const businesses = useBusinesses();
  const businessId = viewAllBusiness(businesses, "analytics.view_all");
  const online = useOnline();
  const search = useSearch({ strict: false }) as Record<string, unknown>;
  const navigate = useNavigate();
  const [menu, setMenu] = useState<CompareMenu>(null);
  // A new business starts with the menus shut.
  const [shownBusiness, setShownBusiness] = useState(businessId);
  if (shownBusiness !== businessId) {
    setShownBusiness(businessId);
    setMenu(null);
  }

  const current = useMonth(businessId, null);
  const months = current.query.data ? compareMonths(search, current.query.data.month) : null;
  const a = useMonth(businessId, months?.month ?? "", months !== null);
  const b = useMonth(businessId, months?.with ?? "", months !== null);

  const state = compareState(businessId, [current.view, a.view, b.view], online);
  const numbersA = a.query.data?.current;
  const numbersB = b.query.data?.current;
  // Nothing to ask while loading or failed: Export to Excel is off (B239).
  const ready = state === "ready" || state === "stale";
  const exporter = useExport(
    businessId,
    online,
    businessId && months && ready ? compareExportAsk(businessId, months) : null,
  );
  const show = (next: CompareMonths) => {
    setMenu(null);
    void navigate({ to: "/insights/compare", search: next });
  };
  return {
    state,
    months,
    // Access gone or a failed first load: the held numbers must not show.
    cards:
      state !== "error" && months && numbersA && numbersB
        ? compareCards(
            { month: months.month, numbers: numbersA },
            { month: months.with, numbers: numbersB },
          )
        : null,
    choices: current.query.data ? monthChoices(current.query.data.month, MENU_MONTHS) : [],
    menu,
    showExport: mayExport(businesses, businessId),
    ...exporter,
    onMenu: (open: CompareMenu) => setMenu(open),
    onPick: (side: "a" | "b", month: string) => {
      if (months) show(side === "a" ? { ...months, month } : { ...months, with: month });
    },
    onShow: show,
    onRetry: () => {
      for (const call of [current, a, b]) void call.query.refetch();
    },
  };
}
