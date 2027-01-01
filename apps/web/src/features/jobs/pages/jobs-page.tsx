import "../jobs.css";
import type { JobsTablePage, JobsTableRow } from "@jovi/shared";
import { DRAWER_ROOM, FilterChips } from "@jovi/ui/web";
import { useNavigate, useRouter, useSearch } from "@tanstack/react-router";
import { type RefObject, useCallback, useRef, useState } from "react";
import { t } from "../../../i18n";
import { useUserId } from "../../auth";
import { ImportLink } from "../../imports";
import { type MarkPaid, MarkPaidCheck, NoticeLine, useMarkPaid } from "../../invoices";
import { useIsNewLook } from "../../new-look";
import {
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
  useCopy,
  useSentMessage,
} from "../../ui";
import { CancelJobsCheck } from "../components/CancelJobsCheck";
import { FilterDrawer } from "../components/FilterDrawer";
import { JobPanel } from "../components/JobPanel";
import { JobsDays } from "../components/JobsDays";
import { type FilterView, JobsFilters } from "../components/JobsFilters";
import { JobsTable } from "../components/JobsTable";
import { JobsPills, JobsToolbar } from "../components/JobsToolbar";
import { LateAssigns } from "../components/LateAssigns";
import { MarkJobPaid } from "../components/MarkJobPaid";
import { NoJobsYet } from "../components/NoJobsYet";
import { LinkedJobBanner, StateBanner } from "../components/StateBanner";
import { jobsPageDrill, type LinkedJob, linkedJob, linkedView, type PageDrill } from "../drill";
import { filterChips } from "../filter-chips";
import { type AskTechs, useAskTechs } from "../hooks/use-ask-techs";
import { type CancelJobsView, useCancelJobs } from "../hooks/use-cancel-jobs";
import { type GiveJob, type GiveTo, useGiveJob } from "../hooks/use-give-job";
import { type GivenTogether, useGivenTogether } from "../hooks/use-given-together";
import type { JobPanelView } from "../hooks/use-job-panel";
import { useJobs } from "../hooks/use-jobs";
import type { JobsPages } from "../hooks/use-jobs-pages";
import { lateOnce } from "../hooks/use-late-failures";
import { type MarkJobPaidView, useMarkJobPaid } from "../hooks/use-mark-job-paid";
import type { useOtherJob } from "../hooks/use-other-job";
import {
  type DateFilter,
  filtersOn,
  isOnlyUnpaid,
  type JobFilters,
  type JobsPageState,
  type QuickView,
} from "../jobs";
import { filterViews, isSaidByPill, pillOf, withPill } from "../list-look";
import { shownText } from "../table";

type PanelProps = JobPanelView & {
  page: JobsTablePage | undefined;
  state: JobsPageState;
  /** The business has no job at all: the page is only the way to the first one (B545). */
  noJobsYet: boolean;
  canCreate: boolean;
  /** B856: the page that imports past jobs; null without `import.run`. */
  importHref: string | null;
  timeZone: string;
  techs: { id: string; name: string }[];
  filters: JobFilters;
  /** The date filter of the rows on screen: the last one while a new one loads. */
  shownDate: DateFilter | null;
  search: string;
  /** B266: the chip words of a drill from Insights ("Cash · November 2026"), null without a drill. */
  drillChip: string | null;
  onDropDrill: () => void;
  selectedId: string | null;
  filtersOpen: boolean;
  filtersButton: RefObject<HTMLButtonElement | null>;
  onSearch: (text: string) => void;
  onFilters: (next: JobFilters) => void;
  onReset: () => void;
  onOpenFilters: () => void;
  onCloseFilters: () => void;
  onSelect: (id: string) => void;
  onCloseJob: () => void;
  onRetryLinked: (() => void) | null;
  /** The open job is of another business (B708): its panel, whatever the list does. */
  other: ReturnType<typeof useOtherJob> | null;
  /** Assign tech in a row: opens the job's panel. */
  onAssign: (id: string) => void;
  markPaid: MarkPaid;
  /** Mark paid of a job closed as not paid (B933). */
  markJobPaid: MarkJobPaidView;
  onMarkPaid: (job: JobsTableRow) => void;
  older: JobsPages["older"];
  onRetry: () => void;
  onClearFilters: () => void;
  /** Null: today's page (ADR 0028, until B920). */
  look: NewLook | null;
};

/** What only the new look needs. */
interface NewLook {
  businessId: string;
  me: string | null;
  give: GiveJob<JobsTableRow>;
  onGiveMany: (jobs: readonly JobsTableRow[], to: GiveTo) => void;
  together: GivenTogether;
  cancelMany: CancelJobsView;
  asking: AskTechs;
  onCopyAddress: (address: string) => void;
}

type Techs = PanelProps["techs"];
const isTech = (techs: Techs, me: string | null) => techs.some(({ id }) => id === me);
/** Nobody but the person who reads it can take a job. */
const worksAlone = (techs: Techs, me: string | null) => techs.length === 1 && isTech(techs, me);

/** What shows under the filters for each state. */
function Body(props: PanelProps) {
  const { state, page } = props;
  if (state === "loading") return <LoadingState label={t("jobs.loading")} />;
  if (state === "error" || (state !== "offline" && !page)) {
    return (
      <ErrorState
        isPage
        title={t("jobs.error")}
        body={t("jobs.errorBody")}
        onRetry={props.onRetry}
        retryVariant="secondary"
      />
    );
  }
  const canClear = filtersOn(props.filters, props.search) || props.drillChip !== null;
  return (
    <>
      <StateBanner state={state} onRetry={props.onRetry} />
      {page && props.look ? (
        <JobsDays
          {...props.look}
          page={page}
          timeZone={props.timeZone}
          date={props.shownDate}
          canAssign={props.canAssign}
          canCancel={props.canCancel}
          techs={props.techs}
          worksAlone={worksAlone(props.techs, props.look.me)}
          selectedId={props.selectedId}
          onSelect={props.onSelect}
          onMarkPaid={props.onMarkPaid}
          older={props.older}
          isUnpaidOnly={pillOf(props.filters, props.look.me) === "unpaid"}
          onlyUnpaid={props.drillChip === null && isOnlyUnpaid(props.filters, props.search)}
          onClearFilters={canClear ? props.onClearFilters : null}
        />
      ) : null}
      {page && !props.look ? (
        <JobsTable
          page={page}
          timeZone={props.timeZone}
          date={props.shownDate}
          selectedId={props.selectedId}
          rowActs={{
            canAssign: props.canAssign,
            onAssign: props.onAssign,
            onMarkPaid: props.onMarkPaid,
          }}
          onSelect={props.onSelect}
          older={props.older}
          onlyUnpaid={props.drillChip === null && isOnlyUnpaid(props.filters, props.search)}
          onClearFilters={canClear ? props.onClearFilters : null}
        />
      ) : null}
    </>
  );
}

/** The job of the list whose panel shows; none when the page shows no list. */
const listJob = ({ state, noJobsYet, openJob }: PanelProps) =>
  state === "error" || state === "no_access" || noJobsYet ? undefined : openJob;

/** The jobs page without hooks (data and state come in), so it renders in node tests. */
export function JobsPanel(props: PanelProps) {
  const { other, onCloseJob } = props;
  // One panel in one place, so it stays through every state of the list.
  return (
    <>
      <JobsList {...props} />
      {other ? (
        <JobPanel
          view={other.panel}
          timeZone={other.timeZone}
          otherBusiness={other.otherBusiness}
          // Customers shows only its own business: no link there.
          isFromCustomer
          onClose={onCloseJob}
        />
      ) : (
        <JobPanel
          view={{ ...props, openJob: listJob(props) }}
          timeZone={props.timeZone}
          onClose={onCloseJob}
        />
      )}
    </>
  );
}

function Toolbar({ needsYouJobs, ...props }: PanelProps & { needsYouJobs: number }) {
  const { look, techs, filters, search, onFilters, onSearch, onOpenFilters } = props;
  const shared = { filters, search, onFilters, onSearch, onOpenFilters };
  if (!look) return <JobsToolbar {...shared} needsYouJobs={needsYouJobs} />;
  const hasMine = techs.length > 1 && isTech(techs, look.me);
  return (
    <JobsPills {...shared} filtersButton={props.filtersButton} me={look.me} hasMine={hasMine} />
  );
}

/** After a 403 or 404 the held jobs must not show. */
const heldPage = ({ state, page }: PanelProps) => (state === "error" ? undefined : page);

/** What the list shows: the views and the search (in the new look in the page's top), and a chip for each filter. */
function ListHead(props: PanelProps) {
  const shown = heldPage(props);
  const { look } = props;
  const chips = filterChips({
    filters: props.filters,
    techs: props.techs,
    onFilters: props.onFilters,
    drill: props.drillChip,
    onDropDrill: props.onDropDrill,
  }).filter(({ id }) => !look || !isSaidByPill(props.filters, look.me, id));
  const note =
    shown && (!look || chips.length > 0 || props.search.trim() !== "")
      ? shownText(shown)
      : undefined;
  // Nothing to say: the list starts right under the page's top.
  if (look && !note && chips.length === 0) return null;
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: "var(--space-lg)",
        marginBlockEnd: "var(--space-lg)",
      }}
    >
      {look ? null : <Toolbar {...props} needsYouJobs={shown?.needsYouJobs ?? 0} />}
      <FilterChips
        note={note}
        chips={chips}
        clear={
          chips.length > 0
            ? { label: t("jobs.chip.clear"), onClear: props.onClearFilters }
            : undefined
        }
      />
    </div>
  );
}

/** One of the views at a time, All first. Mine is All with one tech picked. */
function viewsOf({ filters, onFilters }: PanelProps, me: string | null): FilterView[] {
  const now = pillOf(filters, me);
  return [{ value: "all" as const, label: t("jobs.list.pill.all") }, ...filterViews()].map(
    ({ value, label }) => ({
      label,
      isOn: now === value || (value === "all" && now === "mine"),
      onPress: () => {
        if (value !== "all" || now !== "mine") onFilters(withPill(filters, value, me));
      },
    }),
  );
}

function Filters({ look, ...props }: PanelProps) {
  const shared = {
    open: props.filtersOpen,
    filters: props.filters,
    techs: props.techs,
    count: heldPage({ look, ...props })?.totals.jobs ?? 0,
    onFilters: props.onFilters,
    onReset: props.onReset,
    onClose: props.onCloseFilters,
  };
  if (!look) return <FilterDrawer {...shared} />;
  return (
    <JobsFilters
      {...shared}
      anchor={props.filtersButton}
      me={look.me}
      views={viewsOf({ look, ...props }, look.me)}
      today={props.page?.today ?? new Date().toISOString().slice(0, 10)}
    />
  );
}

function JobsList(props: PanelProps) {
  const hasList = props.state !== "no_access" && !(props.noJobsYet && props.state !== "error");
  const header = (
    <PageHeader
      title={t("jobs.title")}
      {...(!props.look && { subtitle: t("jobs.subtitle") })}
      actions={props.importHref === null ? undefined : <ImportLink href={props.importHref} />}
      tools={hasList && props.look ? <Toolbar {...props} needsYouJobs={0} /> : null}
      // On a phone Import takes no room from the list.
      isOneRow
    />
  );
  if (props.state === "no_access") {
    return (
      <>
        {header}
        <EmptyState icon="user" title={t("jobs.noAccess")} body={t("jobs.noAccessBody")} />
      </>
    );
  }
  // An open job keeps its room free.
  const hasPanel = (props.other ? props.other.panel.openJob : listJob(props)) !== undefined;
  const room = hasPanel ? DRAWER_ROOM : undefined;
  if (props.noJobsYet && props.state !== "error") {
    return (
      <div className={room}>
        <LateAssigns late={props.late} />
        {header}
        <LinkedJobBanner onRetry={props.onRetryLinked} />
        <StateBanner state={props.state} onRetry={props.onRetry} />
        <NoJobsYet
          canCreate={props.canCreate}
          importHref={props.importHref}
          isNewLook={props.look !== null}
        />
      </div>
    );
  }
  return (
    <>
      {/* Its own layer, so the banners stay under an open drawer. */}
      <div ref={props.markPaid.root} className={room} style={{ isolation: "isolate" }}>
        <LateAssigns late={props.late} />
        {header}
        <ListHead {...props} />
        <LinkedJobBanner onRetry={props.onRetryLinked} />
        {props.markPaid.notice ? <NoticeLine notice={props.markPaid.notice} /> : null}
        <Body {...props} />
      </div>
      <MarkPaidCheck check={props.markPaid.check} />
      <MarkJobPaid form={props.markJobPaid.form} returnTo={null} />
      {props.look ? <CancelJobsCheck cancel={props.look.cancelMany} /> : null}
      <Filters {...props} />
    </>
  );
}

/** The page with its hooks; what a link opens comes from the URL, `onLeaveUrl` goes to the plain list. */
function JobsFromUrl({
  drill,
  linked,
  openJob,
  onLeaveUrl,
}: {
  drill: PageDrill | null;
  linked: QuickView | null;
  openJob: LinkedJob | null;
  onLeaveUrl: () => void;
}) {
  const jobs = useJobs(drill, linked, openJob, onLeaveUrl);
  // Another business starts over: a check or an answer of the one before shows nothing here.
  return <JobsOfBusiness key={jobs.businessId} jobs={jobs} />;
}

function JobsOfBusiness({ jobs }: { jobs: ReturnType<typeof useJobs> }) {
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filtersButton = useRef<HTMLButtonElement>(null);
  const markPaid = useMarkPaid(jobs.businessId, jobs.wasRefused);
  const isNewLook = useIsNewLook();
  const me = useUserId();
  // After a 403 or 404 nothing of the held jobs may show, a question about one either.
  const shownId = jobs.wasRefused || jobs.state === "error" ? null : jobs.businessId;
  const { say, sayDone } = useSentMessage(shownId);
  const together = useGivenTogether();
  const cancelMany = useCancelJobs(shownId, (count) =>
    sayDone(t("jobs.choose.canceled", { count })),
  );
  const asking = useAskTechs(shownId, sayDone);
  const { copy } = useCopy();
  const onCopyAddress = async (address: string) => {
    if (await copy("address", address)) sayDone(t("jobs.copy.addressCopied"));
    else sayDone(t("jobs.menu.notCopied"), "error");
  };
  // Its new tech can take a job out of the list, as under Mine.
  const onOpenGiven = (jobId: string) => {
    give.dropLate(jobId);
    jobs.onOpenNamed(jobId);
  };
  const give = useGiveJob<JobsTableRow>(shownId, ({ businessId, job, to }) => {
    const count = together.onGiven(job.id, to.id);
    say({
      businessId,
      // The message counts on as each of the chosen jobs is given.
      what: count > 1 ? t("jobs.choose.jobs", { count }) : (job.customerName ?? job.jobType.name),
      tech: to.name,
      isMine: to.id === me && count === 1,
      onChange: count > 1 ? undefined : () => onOpenGiven(job.id),
    });
  });
  const onGiveMany = (given: readonly JobsTableRow[], to: GiveTo) => {
    together.start(
      given.map(({ id }) => id),
      to.id,
    );
    for (const job of given) give.onGive(job, to);
  };
  const markJobPaid = useMarkJobPaid(jobs.businessId, me, jobs.wasRefused, markPaid.root);
  const onMarkPaid = (job: JobsTableRow) => {
    const { notPaid, unpaidInvoice } = job;
    // The job's own way pays its invoice too; an invoice alone can't pay a job that is not paid.
    if (notPaid) markJobPaid.onAsk({ ...job, notPaid });
    else if (unpaidInvoice) markPaid.onAsk(unpaidInvoice);
  };
  /** Another list: what was said about the one before goes. */
  const forgetThen =
    <Args extends unknown[]>(change: (...args: Args) => void) =>
    (...args: Args) => {
      markPaid.onForget();
      change(...args);
    };
  return (
    <JobsPanel
      {...jobs}
      look={
        isNewLook && jobs.businessId !== null
          ? {
              businessId: jobs.businessId,
              me,
              give: {
                ...give,
                onGive: (job, to) => {
                  together.drop(job.id);
                  give.onGive(job, to);
                },
              },
              onGiveMany,
              together,
              cancelMany,
              asking,
              onCopyAddress: (address) => void onCopyAddress(address),
            }
          : null
      }
      late={lateOnce(give.late, jobs.late)}
      onSelect={(id) => {
        give.dropLate(id);
        jobs.onSelect(id);
      }}
      markPaid={markPaid}
      markJobPaid={markJobPaid}
      onMarkPaid={onMarkPaid}
      onSearch={forgetThen(jobs.onSearch)}
      onDropDrill={forgetThen(jobs.onDropDrill)}
      onFilters={forgetThen(jobs.onFilters)}
      onReset={forgetThen(jobs.onReset)}
      onClearFilters={forgetThen(jobs.onClearFilters)}
      filtersOpen={filtersOpen}
      filtersButton={filtersButton}
      // Pressed again it closes them.
      onOpenFilters={() => setFiltersOpen((isOpen) => !isOpen)}
      onCloseFilters={() => setFiltersOpen(false)}
    />
  );
}

const stay = () => undefined;

/** Under the router: the drill (B266), the linked view (B463) or job (B438) is the URL search, read again here as a
 * test route has no validateSearch. */
function RoutedJobs() {
  const search = useSearch({ strict: false }) as Record<string, unknown>;
  const navigate = useNavigate();
  const leaveUrl = useCallback(() => {
    void navigate({ to: "/jobs", search: {} });
  }, [navigate]);
  return (
    <JobsFromUrl
      drill={jobsPageDrill(search)}
      linked={linkedView(search)}
      openJob={linkedJob(search)}
      onLeaveUrl={leaveUrl}
    />
  );
}

/** `/jobs`: every job of the business, searched and filtered on the server (F10). Outside a
 * router (page tests) there is no URL, so no link opened it. */
export function JobsPage() {
  const router = useRouter({ warn: false });
  return router ? (
    <RoutedJobs />
  ) : (
    <JobsFromUrl drill={null} linked={null} openJob={null} onLeaveUrl={stay} />
  );
}
