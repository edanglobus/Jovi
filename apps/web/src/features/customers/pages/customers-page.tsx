import type { CustomerCard, CustomerSearchPage } from "@jovi/shared";
import { Button, DRAWER_ROOM, EmptyRow, EmptyState } from "@jovi/ui/web";
import { t } from "../../../i18n";
import { objects } from "../../brand";
import { JobPanel, type JobPanelView, LateAssigns } from "../../jobs";
import { useIsNewLook } from "../../new-look";
import {
  Banner,
  ErrorState,
  LoadingState,
  OfflineBanner,
  PageHeader,
  PageSearch,
  searchText,
  useOpenNewJob,
} from "../../ui";
import { CustomerDrawer } from "../components/CustomerDrawer";
import { CustomersTable } from "../components/CustomersTable";
import { CustomersTools, PickedFilters } from "../components/CustomersTools";
import { type CustomersPageState, type DrawerCustomer, nameText } from "../customers";
import { clearFilters, type FiltersView } from "../hooks/use-customer-filters";
import { type CustomerJobsView, useCustomers } from "../hooks/use-customers";

type PanelProps = {
  /** Every customer loaded so far. */
  page: CustomerSearchPage | undefined;
  state: CustomersPageState;
  /** The business's; null until read, so no date shows in the wrong zone. */
  timeZone: string | null;
  /** The business has no customer at all: nothing to search yet. */
  isNew?: boolean;
  search: string;
  /** New look: what the list is filtered and sorted by. */
  filters?: FiltersView;
  selectedId: string | null;
  /** B255: the open customer when not in the list (opened from the URL). */
  customer?: DrawerCustomer;
  /** B255: the customer in the URL is gone (404). */
  gone?: boolean;
  /** The open customer's jobs; only read while `selectedId` is set. */
  jobs?: CustomerJobsView;
  /** B620: the open customer's whole card, once it was read. */
  card?: CustomerCard | undefined;
  /** The card could not be read: asks again. */
  onRetryCard?: (() => void) | undefined;
  /** Shows Edit (display only with `customer.edit`). */
  canEdit?: boolean;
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
  /** Asks for the page after the held ones. */
  onMore: () => void;
  isLoadingMore?: boolean;
  isNewLook?: boolean;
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

/** The first row before the business has any customer (design/v4/empty-states/web-customers.png). */
function FirstCustomer({ canAddJob, isNewLook }: { canAddJob: boolean; isNewLook: boolean }) {
  const openNewJob = useOpenNewJob();
  const words = { title: t("customers.first"), body: t("customers.firstBody") };
  if (isNewLook) {
    return (
      <EmptyState {...words} object={objects.customers}>
        {canAddJob && openNewJob ? (
          <Button icon="plus" onClick={() => openNewJob()}>
            {t("newJob.open")}
          </Button>
        ) : null}
      </EmptyState>
    );
  }
  return (
    <EmptyRow icon="users" {...words}>
      {canAddJob && openNewJob ? (
        <Button variant="secondary" size="sm" icon="plus" onClick={() => openNewJob()}>
          {t("newJob.open")}
        </Button>
      ) : null}
    </EmptyRow>
  );
}

/** Under the heads when no customer shows. */
function NoRows({ isNew, search, canAddJob, isNewLook = false, filters, onSearch }: PanelProps) {
  if (isNew) return <FirstCustomer canAddJob={canAddJob ?? false} isNewLook={isNewLook} />;
  if (isNewLook && filters?.isOn) return <NoFit filters={filters} />;
  const q = searchText(search);
  // The search was just cleared: the list is on its way back.
  if (!q) return null;
  return (
    <EmptyState
      icon="search"
      title={t("customers.noMatch", { q })}
      body={t("customers.noMatchBody")}
      object={objects.search}
    >
      <Button variant="secondary" size="sm" onClick={() => onSearch("")}>
        {t("ui.clearSearch")}
      </Button>
    </EmptyState>
  );
}

/** What shows under the search box for each state. */
function Body(props: PanelProps & { openId: string | undefined }) {
  const { state, page, timeZone } = props;
  if (state === "loading") return <LoadingState label={t("customers.loading")} />;
  if (state === "error" || (state !== "offline" && !page)) {
    return (
      <ErrorState
        isPage
        title={t("customers.error")}
        body={t("customers.errorBody")}
        onRetry={props.onRetry}
        retryVariant="secondary"
      />
    );
  }
  // No zone yet: no rows, so no date shows in the wrong zone.
  if (!page || timeZone === null) return <StateBanner state={state} onRetry={props.onRetry} />;
  if (props.isNewLook && page.items.length === 0) {
    return (
      <>
        <StateBanner state={state} onRetry={props.onRetry} />
        <NoRows {...props} />
      </>
    );
  }
  return (
    <>
      <StateBanner state={state} onRetry={props.onRetry} />
      <CustomersTable
        page={page}
        timeZone={timeZone}
        openId={props.openId}
        onSelect={props.onSelect}
        isLoadingMore={props.isLoadingMore ?? false}
        onMore={props.onMore}
        outline={props.isNew ?? false}
        isNewLook={props.isNewLook ?? false}
        canAddJob={props.canAddJob ?? false}
        filters={props.filters}
        empty={<NoRows {...props} />}
      />
    </>
  );
}

/** The top's tools: the search, and in the new look the pills and Filters too. */
function Tools(props: PanelProps) {
  if (props.isNew) return null;
  return props.isNewLook && props.filters ? (
    <CustomersTools {...props} filters={props.filters} />
  ) : (
    <PageSearch value={props.search} label={t("customers.search")} onChange={props.onSearch} />
  );
}

/** What is picked, over a list that shows. */
const Picked = ({ isNewLook, page, filters }: PanelProps) =>
  isNewLook && page && filters ? <PickedFilters filters={filters} /> : null;

/** Nobody fits what is picked: each thing picked is a chip over this. */
function NoFit({ filters }: { filters: FiltersView }) {
  return (
    <EmptyState
      icon="sliders"
      title={t("customers.filter.noFit")}
      body={t("customers.filter.noFitBody")}
      object={objects.search}
    >
      <Button variant="secondary" size="sm" onClick={() => clearFilters(filters)}>
        {t("customers.filter.clear")}
      </Button>
    </EmptyState>
  );
}

/** The customers page without hooks (data and state come in), so it renders in node tests. */
export function CustomersPanel(props: PanelProps) {
  const title = { title: t("customers.title"), subtitle: t("customers.subtitle") };
  if (props.state === "no_access") {
    return (
      <>
        <PageHeader {...title} />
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
        <PageHeader {...title} tools={<Tools {...props} />} />
        {props.gone ? (
          <Banner type="warning" title={t("customers.gone")} body={t("customers.goneBody")} />
        ) : null}
        <Picked {...props} page={shown} />
        <Body {...props} openId={open?.id} />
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
          card={props.card}
          onRetryCard={props.onRetryCard}
          canEdit={props.canEdit}
          canAddJob={props.canAddJob}
          onOpenJob={props.onOpenJob}
          returnTo={props.returnTo}
          isNewLook={props.isNewLook ?? false}
          onClose={props.onCloseCustomer}
        />
      )}
    </>
  );
}

/** `/customers`: the business's customers, searched and paged on the server (F8, F10). */
export function CustomersPage() {
  const isNewLook = useIsNewLook();
  return <CustomersPanel {...useCustomers(isNewLook)} isNewLook={isNewLook} />;
}
