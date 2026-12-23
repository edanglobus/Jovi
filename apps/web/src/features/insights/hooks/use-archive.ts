// The months of the business since it started. Asked again on window focus and on Try again
// (TanStack Query); no polling. The year lives in the URL search; pressing a chip navigates.
import { codeOf } from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { useBusinesses } from "../../auth";
import { useOnline, viewAllBusiness } from "../../ui";
import { readHistoryMonths } from "../api";
import {
  type ArchiveYear,
  archiveEmpty,
  archiveExportBody,
  archiveFileName,
  archiveRows,
  archiveYear,
  yearChips,
} from "../archive";
import { insightsState, mayExport } from "../insights";
import { useExport } from "./use-export";

export function useArchive() {
  const businesses = useBusinesses();
  const businessId = viewAllBusiness(businesses, "analytics.view_all");
  const online = useOnline();
  const search = useSearch({ strict: false }) as Record<string, unknown>;
  const navigate = useNavigate();

  const query = useQuery({
    queryKey: ["insights", "history", businessId],
    queryFn: () => readHistoryMonths({ businessId: businessId as string }),
    enabled: businessId !== null,
    staleTime: 0,
  });
  const state = insightsState(businessId, {
    isPending: query.isPending,
    hasData: query.data !== undefined,
    isEmpty: query.data !== undefined && archiveEmpty(query.data.months),
    errorCode: query.error ? (codeOf(query.error) ?? "internal") : null,
    online,
  });
  // Access gone: the held months must not show.
  const answer = state === "error" ? undefined : query.data;
  const years = answer?.years.map((one) => one.year) ?? [];
  const year = archiveYear(search, years);
  // The pressed year's jobs (B211); nothing to ask until the months (and time zone) are held.
  const exporter = useExport(
    businessId,
    online,
    businessId && answer
      ? {
          body: archiveExportBody(businessId, year, answer.timeZone),
          fileName: (jobs) => archiveFileName(year, jobs),
        }
      : null,
  );
  return {
    state,
    empty: answer !== undefined && archiveEmpty(answer.months),
    chips: answer ? yearChips(years, year) : [],
    rows: answer ? archiveRows(answer.months, year) : [],
    showExport: mayExport(businesses, businessId),
    ...exporter,
    onYear: (next: ArchiveYear) => {
      void navigate({ to: "/insights/history", search: { year: next } });
      // No banner from another year.
      exporter.reset();
    },
    onOpenMonth: (href: string) => {
      void navigate({ href });
    },
    onRetry: () => {
      void query.refetch();
    },
  };
}
