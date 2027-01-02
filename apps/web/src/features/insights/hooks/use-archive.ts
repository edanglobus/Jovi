// The months of the business since it started. Asked again on window focus and on Try again
// (TanStack Query); no polling. The year lives in the URL search; pressing a chip navigates.
import { useNavigate, useSearch } from "@tanstack/react-router";
import { useBusinesses } from "../../auth";
import { importJobsHref } from "../../imports";
import { useIsNewLook } from "../../new-look";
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
import { archiveSearch } from "../url";
import { useExport } from "./use-export";
import { useRead } from "./use-read";

export function useArchive() {
  const businesses = useBusinesses();
  const businessId = viewAllBusiness(businesses, "analytics.view_all");
  const online = useOnline();
  const search = useSearch({ strict: false }) as Record<string, unknown>;
  const navigate = useNavigate();

  const query = useRead({
    queryKey: ["insights", "history", businessId],
    queryFn: () => readHistoryMonths({ businessId: businessId as string }),
    enabled: businessId !== null,
  });
  const state = insightsState(businessId, {
    ...query,
    isEmpty: query.data !== undefined && archiveEmpty(query.data.months),
    online,
  });
  const answer = query.data;
  const { from } = archiveSearch(search);
  const years = answer?.years.map((one) => one.year) ?? [];
  const year = archiveYear(search, years, useIsNewLook());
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
    isFromMoney: from !== undefined,
    empty: answer !== undefined && archiveEmpty(answer.months),
    chips: answer ? yearChips(years, year) : [],
    rows: answer ? archiveRows(answer.months, year) : [],
    importHref:
      businessId !== null && (businesses[businessId] ?? []).includes("import.run")
        ? importJobsHref(businessId)
        : null,
    showExport: mayExport(businesses, businessId),
    ...exporter,
    onYear: (next: ArchiveYear) => {
      void navigate({ to: "/insights/history", search: { year: next, ...(from && { from }) } });
      // No banner from another year.
      exporter.reset();
    },
    onOpenMonth: (href: string) => {
      void navigate({ href });
    },
    onRetry: query.refetch,
  };
}
