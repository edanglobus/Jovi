import type { JobsTablePage } from "@jovi/shared";
import { DRAWER_ROOM, FilterChips } from "@jovi/ui/web";
import { useNavigate, useRouter, useSearch } from "@tanstack/react-router";
import { useCallback, useState } from "react";
import { t } from "../../../i18n";
import {
  EmptyState,
  ErrorState,
  type JobsDrill,
  jobsDrillSearch,
  LoadingState,
  OverPanel,
  PageHeader,
} from "../../ui";
import { FilterDrawer } from "../components/FilterDrawer";
import { JobPanel } from "../components/JobPanel";
import { JobsTable } from "../components/JobsTable";
import { JobsToolbar } from "../components/JobsToolbar";
import { LateAssigns } from "../components/LateAssigns";
import { NoJobsYet } from "../components/NoJobsYet";
import { StateBanner } from "../components/StateBanner";
import { filterChips } from "../filter-chips";
import type { JobPanelView } from "../hooks/use-job-panel";
import { useJobs } from "../hooks/use-jobs";
import type { JobsPages } from "../hooks/use-jobs-pages";
import { type DateFilter, filtersOn, type JobFilters, type JobsPageState } from "../jobs";
import { shownText } from "../table";

type PanelProps = JobPanelView & {
  page: JobsTablePage | undefined;
  state: JobsPageState;
  /** The business has no job at all: the page is only the way to the first one (B545). */
  noJobsYet: boolean;
  canCreate: boolean;
  timeZone: string;
  techs: { id: string; name: string }[];
  filters: JobFilters;
  /** The date filter of the rows on screen: the last one while a new one loads. */
  shownDate: DateFilter | null;
  search: string;
  /** B266: the This month drill's chip words ("Cash · November 2026"), null without a drill. */
  drillChip: string | null;
  onDropDrill: () => void;
  selectedId: string | null;
  filtersOpen: boolean;
  onSearch: (text: string) => void;
  onFilters: (next: JobFilters) => void;
  onReset: () => void;
  onOpenFilters: () => void;
  onCloseFilters: () => void;
  onSelect: (id: string) => void;
  onCloseJob: () => void;
  /** Assign tech in a row: opens the job's panel. */
  onAssign: (id: string) => void;
  older: JobsPages["older"];
  onRetry: () => void;
  onClearFilters: () => void;
};

/** What shows under the filters for each state. */
function Body(props: PanelProps) {
  const { state, page } = props;
  if (state === "loading") return <LoadingState label={t("jobs.loading")} />;
  if (state === "error" || (state !== "offline" && !page)) {
    return (
      <ErrorState title={t("jobs.error")} body={t("jobs.errorBody")} onRetry={props.onRetry} />
    );
  }
  const canClear = filtersOn(props.filters, props.search) || props.drillChip !== null;
  return (
    <>
      <StateBanner state={state} onRetry={props.onRetry} />
      {page ? (
        <JobsTable
          page={page}
          timeZone={props.timeZone}
          date={props.shownDate}
          selectedId={props.selectedId}
          canAssign={props.canAssign}
          onSelect={props.onSelect}
          onAssign={props.onAssign}
          older={props.older}
          onClearFilters={canClear ? props.onClearFilters : null}
        />
      ) : null}
    </>
  );
}

/** The jobs page without hooks (data and state come in), so it renders in node tests. */
export function JobsPanel(props: PanelProps) {
  const header = <PageHeader title={t("jobs.title")} subtitle={t("jobs.subtitle")} />;
  if (props.state === "no_access") {
    return (
      <>
        {header}
        <EmptyState icon="user" title={t("jobs.noAccess")} body={t("jobs.noAccessBody")} />
      </>
    );
  }
  if (props.noJobsYet && props.state !== "error") {
    return (
      <>
        <LateAssigns late={props.late} />
        {header}
        <StateBanner state={props.state} onRetry={props.onRetry} />
        <NoJobsYet canCreate={props.canCreate} />
      </>
    );
  }
  // After a 403 or 404 the held jobs must not show, the drawer's either.
  const shown = props.state === "error" ? undefined : props.page;
  const openJob = props.state === "error" ? undefined : props.openJob;
  const chips = filterChips({
    filters: props.filters,
    techs: props.techs,
    onFilters: props.onFilters,
    drill: props.drillChip,
    onDropDrill: props.onDropDrill,
  });
  return (
    <>
      {/* Its own layer, so the banners stay under an open drawer. An open job keeps its room free. */}
      <div className={openJob && DRAWER_ROOM} style={{ isolation: "isolate" }}>
        <LateAssigns late={props.late} />
        {header}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "var(--space-lg)",
            marginBlockEnd: "var(--space-lg)",
          }}
        >
          <JobsToolbar
            filters={props.filters}
            needsYouJobs={shown?.needsYouJobs ?? 0}
            search={props.search}
            onFilters={props.onFilters}
            onSearch={props.onSearch}
            onOpenFilters={props.onOpenFilters}
          />
          <FilterChips
            note={shown && shownText(shown)}
            chips={chips}
            clear={
              chips.length > 0
                ? { label: t("jobs.chip.clear"), onClear: props.onClearFilters }
                : undefined
            }
          />
        </div>
        <Body {...props} />
      </div>
      <OverPanel>
        <FilterDrawer
          open={props.filtersOpen}
          filters={props.filters}
          techs={props.techs}
          count={shown?.totals.jobs ?? 0}
          onFilters={props.onFilters}
          onReset={props.onReset}
          onClose={props.onCloseFilters}
        />
      </OverPanel>
      <JobPanel view={{ ...props, openJob }} timeZone={props.timeZone} onClose={props.onCloseJob} />
    </>
  );
}

/** The page with its hooks; `drill` from the URL, `onDropDrill` goes back to the plain list. */
function JobsWithDrill({
  drill,
  onDropDrill,
}: {
  drill: JobsDrill | null;
  onDropDrill: () => void;
}) {
  const [filtersOpen, setFiltersOpen] = useState(false);
  const jobs = useJobs(drill, onDropDrill);
  return (
    <JobsPanel
      {...jobs}
      filtersOpen={filtersOpen}
      onOpenFilters={() => setFiltersOpen(true)}
      onCloseFilters={() => setFiltersOpen(false)}
    />
  );
}

const noDrop = () => undefined;

/** Under the router: the drill is the URL search (B266), read again here as a test route has no
 * validateSearch. */
function RoutedJobs() {
  const drill = jobsDrillSearch(useSearch({ strict: false }) as Record<string, unknown>);
  const navigate = useNavigate();
  const dropDrill = useCallback(() => {
    void navigate({ to: "/jobs", search: {} });
  }, [navigate]);
  return <JobsWithDrill drill={drill} onDropDrill={dropDrill} />;
}

/** `/jobs`: every job of the business, searched and filtered on the server (F10). Outside a
 * router (page tests) there is no URL, so no drill. */
export function JobsPage() {
  const router = useRouter({ warn: false });
  return router ? <RoutedJobs /> : <JobsWithDrill drill={null} onDropDrill={noDrop} />;
}
