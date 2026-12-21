import type { JobSearchPage } from "@jovi/shared";
import { useNavigate, useRouter, useSearch } from "@tanstack/react-router";
import { useCallback, useState } from "react";
import { t } from "../../../i18n";
import {
  EmptyState,
  ErrorState,
  type JobsDrill,
  jobsDrillSearch,
  LoadingState,
  PageHeader,
  PagingFooter,
  tableCard,
  text,
} from "../../ui";
import { FilterBar } from "../components/FilterBar";
import { FilterDrawer } from "../components/FilterDrawer";
import { JobDrawer } from "../components/JobDrawer";
import { JobsTable } from "../components/JobsTable";
import { QuickViews } from "../components/QuickViews";
import { StateBanner } from "../components/StateBanner";
import type { CancelView } from "../hooks/use-cancel";
import type { ChooseTechView } from "../hooks/use-choose-tech";
import type { ClosePhotoView } from "../hooks/use-close-photo";
import type { CorrectionView } from "../hooks/use-correction";
import type { EditJobView } from "../hooks/use-edit-job";
import type { JobDetailView } from "../hooks/use-job-detail";
import type { ShareView } from "../hooks/use-job-share";
import { useJobs } from "../hooks/use-jobs";
import type { ResendView } from "../hooks/use-resend";
import {
  countText,
  filtersOn,
  type JobFilters,
  type JobsPageState,
  showingText,
  totalsOf,
} from "../jobs";

type PanelProps = {
  page: JobSearchPage | undefined;
  state: JobsPageState;
  timeZone: string;
  techs: { id: string; name: string }[];
  filters: JobFilters;
  search: string;
  /** B266: the This month drill's chip words ("Cash · November 2026"), none without a drill. */
  drillChip?: string | null;
  onDropDrill?: () => void;
  /** 1 based. */
  pageNumber: number;
  selectedId: string | null;
  /** The open job's contact and timeline (B157). */
  detail: JobDetailView;
  /** The open done job's Money card and correction (B240). */
  correction: CorrectionView;
  /** An open job's Money card and tech share change (B296). */
  share?: ShareView;
  /** B255: Resend and Choose a tech show only with `job.assign` (display only). */
  canAssign?: boolean;
  resend?: ResendView;
  choose?: ChooseTechView;
  /** B227: Cancel job shows only with `job.cancel` (display only). */
  canCancel?: boolean;
  cancel?: CancelView;
  /** B273: Edit job (display only with `job.create`). */
  edit?: EditJobView;
  /** B314: the open done job's close photo. */
  closePhoto?: ClosePhotoView;
  userId?: string | null;
  filtersOpen: boolean;
  onSearch: (text: string) => void;
  onFilters: (next: JobFilters) => void;
  onReset: () => void;
  onOpenFilters: () => void;
  onCloseFilters: () => void;
  onSelect: (id: string) => void;
  onCloseJob: () => void;
  onBack: () => void;
  onAhead: () => void;
  onRetry: () => void;
  onClearFilters: () => void;
};

/** The held page: banner, count, table and paging footer. */
function HeldList(props: PanelProps & { page: JobSearchPage }) {
  const { page } = props;
  return (
    <>
      <StateBanner state={props.state} onRetry={props.onRetry} />
      <section style={tableCard}>
        <p
          style={{
            ...text("subhead"),
            margin: 0,
            padding: "var(--space-md) var(--space-lg)",
            color: "var(--color-ink-muted)",
            textAlign: "end",
          }}
        >
          {countText(page)}
        </p>
        <JobsTable
          jobs={page.items}
          timeZone={props.timeZone}
          selectedId={props.selectedId}
          onSelect={props.onSelect}
        />
        <PagingFooter
          showing={showingText(page, props.pageNumber)}
          back={props.pageNumber > 1}
          ahead={page.nextCursor !== null}
          onBack={props.onBack}
          onAhead={props.onAhead}
        />
      </section>
    </>
  );
}

/** What shows under the filters for each state. */
function Body(props: PanelProps) {
  const { state, page } = props;
  if (state === "loading") return <LoadingState label={t("jobs.loading")} />;
  if (state === "error" || (state !== "offline" && !page)) {
    return (
      <ErrorState title={t("jobs.error")} body={t("jobs.errorBody")} onRetry={props.onRetry} />
    );
  }
  if (state === "empty") {
    const clear = filtersOn(props.filters, props.search) || Boolean(props.drillChip);
    return (
      <EmptyState
        icon="list"
        title={t("jobs.empty")}
        body={t("jobs.emptyBody")}
        action={
          clear ? { label: t("jobs.clearFilters"), onPress: props.onClearFilters } : undefined
        }
      />
    );
  }
  if (!page) return <StateBanner state={state} onRetry={props.onRetry} />;
  return <HeldList {...props} page={page} />;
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
  // After a 403 or 404 the held jobs must not show, the drawer's either.
  const shown = props.state === "error" ? undefined : props.page;
  return (
    <>
      {header}
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: "var(--space-lg)",
          marginBlockEnd: "var(--space-lg)",
        }}
      >
        <QuickViews filters={props.filters} onFilters={props.onFilters} />
        <FilterBar
          filters={props.filters}
          search={props.search}
          onSearch={props.onSearch}
          onFilters={props.onFilters}
          onOpenFilters={props.onOpenFilters}
          drillChip={props.drillChip ?? null}
          onDropDrill={props.onDropDrill ?? (() => undefined)}
        />
      </div>
      <Body {...props} />
      <FilterDrawer
        open={props.filtersOpen}
        filters={props.filters}
        techs={props.techs}
        count={totalsOf(shown).jobs}
        onFilters={props.onFilters}
        onReset={props.onReset}
        onClose={props.onCloseFilters}
      />
      <JobDrawer
        job={shown?.items.find((job) => job.id === props.selectedId)}
        detail={props.detail}
        correction={props.correction}
        share={props.share}
        canAssign={props.canAssign ?? false}
        resend={props.resend}
        choose={props.choose}
        canCancel={props.canCancel ?? false}
        cancel={props.cancel}
        edit={props.edit}
        closePhoto={props.closePhoto}
        userId={props.userId ?? null}
        timeZone={props.timeZone}
        onClose={props.onCloseJob}
      />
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
