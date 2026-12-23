import type { CustomerSearchPage } from "@jovi/shared";
import { DRAWER_ROOM } from "@jovi/ui/web";
import { t } from "../../../i18n";
import { JobPanel, type JobPanelView, LateAssigns } from "../../jobs";
import {
  Banner,
  EmptyState,
  ErrorState,
  LoadingState,
  OfflineBanner,
  PageHeader,
  PagingFooter,
  SearchBox,
  searchText,
  tableCard,
} from "../../ui";
import { CustomerDrawer } from "../components/CustomerDrawer";
import { CustomersTable } from "../components/CustomersTable";
import {
  type CustomersPageState,
  countText,
  type DrawerCustomer,
  nameText,
  showingText,
} from "../customers";
import { type CustomerJobsView, useCustomers } from "../hooks/use-customers";

type PanelProps = {
  page: CustomerSearchPage | undefined;
  state: CustomersPageState;
  /** The business's; null until read, so no date shows in the wrong zone. */
  timeZone: string | null;
  search: string;
  /** 1 based. */
  pageNumber: number;
  selectedId: string | null;
  /** B255: the open customer when not on the shown page (opened from the URL). */
  customer?: DrawerCustomer;
  /** B255: the customer in the URL is gone (404). */
  gone?: boolean;
  /** The open customer's jobs; only read while `selectedId` is set. */
  jobs?: CustomerJobsView;
  /** Shows New job for them (display only with `job.create`). */
  canAddJob?: boolean;
  /** B469: one of their jobs, open in the same panel while `openJobId` is set. */
  job?: JobPanelView;
  openJobId?: string | null;
  onOpenJob?: (jobId: string) => void;
  onLeaveJob?: () => void;
  returnTo?: () => HTMLElement | null;
  onSearch: (text: string) => void;
  onSelect: (id: string) => void;
  onCloseCustomer: () => void;
  onBack: () => void;
  onAhead: () => void;
  onRetry: () => void;
};

/** The offline or "Couldn't refresh" banner above a held list; nothing otherwise. */
function StateBanner({ state, onRetry }: { state: CustomersPageState; onRetry: () => void }) {
  if (state === "offline") return <OfflineBanner onRetry={onRetry} />;
  if (state !== "stale") return null;
  return (
    <Banner
      type="warning"
      title={t("customers.stale")}
      body={t("customers.staleBody")}
      action={{ label: t("ui.error.retry"), onPress: onRetry }}
    />
  );
}

/** What shows under the search box for each state. */
function Body(props: PanelProps) {
  const { state, page, timeZone } = props;
  if (state === "loading") return <LoadingState label={t("customers.loading")} />;
  if (state === "error" || (state !== "offline" && !page)) {
    return (
      <ErrorState
        title={t("customers.error")}
        body={t("customers.errorBody")}
        onRetry={props.onRetry}
      />
    );
  }
  if (state === "empty") {
    const q = searchText(props.search);
    return q ? (
      <EmptyState
        icon="search"
        title={t("customers.noMatch", { q })}
        body={t("customers.noMatchBody")}
      />
    ) : (
      <EmptyState icon="users" title={t("customers.empty")} body={t("customers.emptyBody")} />
    );
  }
  // No zone yet: no rows, so no date shows in the wrong zone.
  if (!page || timeZone === null) return <StateBanner state={state} onRetry={props.onRetry} />;
  return (
    <>
      <StateBanner state={state} onRetry={props.onRetry} />
      <section style={tableCard}>
        <CustomersTable
          customers={page.items}
          timeZone={timeZone}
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

/** The customers page without hooks (data and state come in), so it renders in node tests. */
export function CustomersPanel(props: PanelProps) {
  if (props.state === "no_access") {
    return (
      <>
        <PageHeader title={t("customers.title")} />
        <EmptyState
          icon="user"
          title={t("customers.noAccess")}
          body={t("customers.noAccessBody")}
        />
      </>
    );
  }
  // After a 403 or 404 the held customers must not show, the drawer's either.
  const shown = props.state === "error" ? undefined : props.page;
  const open =
    shown?.items.find((customer) => customer.id === props.selectedId) ??
    (shown && props.customer?.id === props.selectedId ? props.customer : undefined);
  const job = open && props.openJobId ? props.job : undefined;
  return (
    <>
      {/* Its own layer, so the banners stay under an open panel, which keeps its room free. */}
      <div className={open && DRAWER_ROOM} style={{ isolation: "isolate" }}>
        <LateAssigns late={props.job?.late ?? []} />
        <PageHeader title={t("customers.title")} subtitle={shown ? countText(shown) : undefined} />
        <div style={{ marginBlockEnd: "var(--space-lg)" }}>
          <SearchBox value={props.search} label={t("customers.search")} onChange={props.onSearch} />
        </div>
        {props.gone ? (
          <Banner type="warning" title={t("customers.gone")} body={t("customers.goneBody")} />
        ) : null}
        <Body {...props} />
      </div>
      {open && job && props.timeZone !== null ? (
        <JobPanel
          view={job}
          timeZone={props.timeZone}
          back={{ label: nameText(open), onBack: () => props.onLeaveJob?.() }}
          returnTo={props.returnTo}
          isFromCustomer
          onClose={props.onCloseCustomer}
        />
      ) : (
        <CustomerDrawer
          customer={open}
          jobs={props.jobs}
          timeZone={props.timeZone}
          canAddJob={props.canAddJob}
          onOpenJob={props.onOpenJob}
          returnTo={props.returnTo}
          onClose={props.onCloseCustomer}
        />
      )}
    </>
  );
}

/** `/customers`: the business's customers, searched and paged on the server (F8, F10). */
export function CustomersPage() {
  return <CustomersPanel {...useCustomers()} />;
}
