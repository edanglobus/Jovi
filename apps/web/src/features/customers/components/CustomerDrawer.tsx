// The customer beside the table in the shared side panel (B469, design/v4/side-panel/web-customer.png):
// what they spent, how to reach them and every job. A job opens in the same place (`JobPanel`).
import { type CustomerCard, callUrl, type JobSearchRow } from "@jovi/shared";
import {
  Button,
  Drawer,
  type DrawerFact,
  DrawerFacts,
  DrawerNote,
  DrawerOpenRow,
  DrawerPeople,
  DrawerRow,
  DrawerSection,
  DrawerStats,
  type DrawerTabsProps,
  TextLink,
} from "@jovi/ui/web";
import { type ReactNode, useState } from "react";
import { personName, t } from "../../../i18n";
import { headStatus, stepCell } from "../../jobs";
import { ContactLinks, phoneText, useNow, useOpenNewJob } from "../../ui";
import {
  type DrawerCustomer,
  doneAmount,
  jobParts,
  jobRowLine,
  jobTotals,
  nameText,
  newJobText,
  statsOf,
} from "../customers";
import type { CustomerJobsView } from "../hooks/use-customers";
import { EditCustomer } from "./EditCustomer";

type Props = {
  customer: DrawerCustomer | undefined;
  jobs: CustomerJobsView | undefined;
  timeZone: string | null;
  /** Their email and properties too, once read (B620). */
  card?: CustomerCard | undefined;
  /** The card could not be read: asks again. */
  onRetryCard?: (() => void) | undefined;
  /** `customer.edit` in this business (display only, the API decides). */
  canEdit?: boolean;
  /** `job.create` in this business (display only, the API decides). */
  canAddJob?: boolean;
  onOpenJob?: (jobId: string) => void;
  returnTo?: () => HTMLElement | null;
  isNewLook?: boolean;
  onClose: () => void;
};

const retry = (onRetry: () => void) => <TextLink onClick={onRetry}>{t("ui.error.retry")}</TextLink>;

function Numbers({
  jobs,
  businessId,
  timeZone,
}: {
  jobs: CustomerJobsView;
  businessId: string;
  timeZone: string;
}) {
  const now = useNow();
  const first = jobs.pages[0];
  if (!first) return null;
  return (
    <DrawerSection>
      <DrawerStats items={statsOf(first, businessId, timeZone, now)} />
    </DrawerSection>
  );
}

/** Their email, and the tech who typed it (B596). */
function Email({ card: { email, emailAddedBy } }: { card: CustomerCard }) {
  return (
    <>
      {email}
      {emailAddedBy ? (
        <span className="block text-text-tertiary">
          {t("jobs.detail.addedBy", { name: personName(emailAddedBy.name) })}
        </span>
      ) : null}
    </>
  );
}

function Details({ customer, card }: { customer: DrawerCustomer; card: CustomerCard | undefined }) {
  const { company, phone, lastAddress } = customer;
  const facts: DrawerFact[] = [
    ...(company ? [{ label: t("customers.company"), value: company }] : []),
    ...(lastAddress ? [{ label: t("jobs.panel.address"), value: lastAddress }] : []),
    {
      label: t("jobs.panel.phone"),
      value: <TextLink href={callUrl(phone)}>{phoneText(phone)}</TextLink>,
    },
    ...(card?.email ? [{ label: t("customers.email"), value: <Email card={card} /> }] : []),
  ];
  return (
    <DrawerSection title={t("jobs.panel.details")}>
      <DrawerFacts items={facts} />
    </DrawerSection>
  );
}

/** Their places by name (B620); New job offers them as its address. */
function Properties({ properties }: Pick<CustomerCard, "properties">) {
  if (properties.length === 0) return null;
  return (
    <DrawerSection title={t("customers.properties")}>
      {properties.map(({ label, address }, at) => {
        // Two can have the same name.
        const name = t("customers.property", { number: at + 1 });
        return <DrawerRow key={name} icon="map" title={label ?? name} line={address} />;
      })}
    </DrawerSection>
  );
}

function JobRows({
  rows,
  timeZone,
  isNewLook = false,
  onOpenJob,
}: {
  rows: JobSearchRow[];
  timeZone: string;
  isNewLook?: boolean;
  onOpenJob: (jobId: string) => void;
}) {
  const now = useNow();
  /** The money of a job says it is done: only another status is said. */
  const status = (job: JobSearchRow) => {
    if (job.status === "done" && job.amountCents !== null) return {};
    return isNewLook
      ? { step: stepCell({ ...job, lateSince: null }, now) }
      : { badge: headStatus(job) };
  };
  return (
    // The notes keep their line breaks.
    <div className="whitespace-pre-line">
      <DrawerPeople>
        {rows.map((job) => (
          <DrawerOpenRow
            key={job.id}
            title={job.jobType.name}
            line={jobRowLine(job, timeZone, now)}
            amount={doneAmount(job)}
            {...status(job)}
            onOpen={() => onOpenJob(job.id)}
          />
        ))}
      </DrawerPeople>
    </div>
  );
}

/** Around the rows: loading, a failure, none, and the way to more. */
function Jobs({ jobs, children }: { jobs: CustomerJobsView; children: ReactNode }) {
  if (jobs.state === "loading") {
    return <DrawerNote role="status">{t("customers.drawer.loading")}</DrawerNote>;
  }
  if (jobs.state === "error") {
    return (
      <DrawerNote role="alert" action={retry(jobs.onRetry)}>
        {t("customers.drawer.error")}
      </DrawerNote>
    );
  }
  if (rowsOf(jobs).length === 0) return <DrawerNote>{t("customers.drawer.noJobs")}</DrawerNote>;
  return (
    <>
      {jobs.state === "stale" ? (
        <DrawerNote role="alert" action={retry(jobs.onRetry)}>
          {t("customers.stale")}
        </DrawerNote>
      ) : null}
      {children}
      {jobs.state === "more_failed" ? (
        <DrawerNote role="alert" action={retry(jobs.onMore)}>
          {t("customers.drawer.moreError")}
        </DrawerNote>
      ) : jobs.hasMore ? (
        <TextLink onClick={jobs.onMore}>{t("customers.drawer.more")}</TextLink>
      ) : null}
    </>
  );
}

const rowsOf = (jobs: CustomerJobsView) => jobs.pages.flatMap((page) => page.items);

type Shown = {
  customer: DrawerCustomer;
  jobs: CustomerJobsView;
  timeZone: string;
  card: CustomerCard | undefined;
  onRetryCard: (() => void) | undefined;
  onOpenJob: (jobId: string) => void;
};

/** Who they are: how to reach them, their places, and a card that couldn't load. */
function About({ customer, card, onRetryCard }: Shown) {
  return (
    <>
      <Details customer={customer} card={card} />
      {onRetryCard ? (
        <DrawerSection>
          <DrawerNote role="alert" action={retry(onRetryCard)}>
            {t("customers.drawer.cardError")}
          </DrawerNote>
        </DrawerSection>
      ) : null}
      <Properties properties={card?.properties ?? []} />
    </>
  );
}

/** What is still open first, then what was done (design/v4/servlex-look/22-today-colors-web.webp). */
function JobParts({ jobs, timeZone, onOpenJob }: Shown) {
  const { ahead, before } = jobParts(rowsOf(jobs));
  const parts = [
    { title: t("customers.drawer.comingUp"), titleStep: "accepted", rows: ahead },
    { title: t("customers.drawer.before"), titleStep: "done", rows: before },
  ] as const;
  return (
    <Jobs jobs={jobs}>
      {parts.map(({ title, titleStep, rows }) =>
        rows.length > 0 ? (
          <DrawerSection key={title} title={title} titleStep={titleStep}>
            <JobRows rows={rows} isNewLook {...{ timeZone, onOpenJob }} />
          </DrawerSection>
        ) : null,
      )}
    </Jobs>
  );
}

type CustomerTab = "jobs" | "about";

/** The new look's tabs; each customer opens on their jobs. */
function useTabs(openId: string | undefined): (shown: Shown) => DrawerTabsProps {
  const [open, setOpen] = useState<{ id: string; tab: CustomerTab } | null>(null);
  if (open && open.id !== openId) setOpen(null);
  return (shown) => {
    const { id, businessId } = shown.customer;
    const first = shown.jobs.pages[0];
    return {
      label: t("customers.tabs"),
      items: [
        {
          value: "jobs",
          label: first
            ? t("customers.tab.jobs", { count: jobTotals(first, businessId).jobs })
            : t("customers.drawer.jobs"),
          content: <JobParts {...shown} />,
        },
        { value: "about", label: t("customers.tab.about"), content: <About {...shown} /> },
      ] satisfies { value: CustomerTab; label: string; content: ReactNode }[],
      value: open?.id === id ? open.tab : "jobs",
      onValueChange: (tab) => setOpen({ id, tab: tab as CustomerTab }),
    };
  };
}

export function CustomerDrawer({
  customer,
  jobs,
  timeZone,
  card,
  onRetryCard,
  canEdit = false,
  canAddJob = false,
  onOpenJob = () => undefined,
  returnTo,
  isNewLook = false,
  onClose,
}: Props) {
  const openNewJob = useOpenNewJob();
  const tabsOf = useTabs(customer?.id);
  /** The card its edit started from: only that customer's form shows. */
  const [editing, setEditing] = useState<CustomerCard | null>(null);
  if (!customer || !jobs || timeZone === null) return null;
  if (editing?.id === customer.id) {
    return (
      <EditCustomer
        customer={editing}
        canSuggest={canAddJob}
        returnTo={returnTo}
        onDone={() => setEditing(null)}
        onClose={() => {
          setEditing(null);
          onClose();
        }}
      />
    );
  }
  const { businessId, phone, name, lastAddress: address } = customer;
  const newJob = canAddJob ? openNewJob : null;
  const shown = { customer, jobs, timeZone, card, onRetryCard, onOpenJob };
  return (
    <Drawer
      open
      modal={false}
      subject={customer.id}
      isGrouped={isNewLook}
      tabs={isNewLook ? tabsOf(shown) : undefined}
      eyebrow={t("customers.drawer.eyebrow")}
      title={nameText(customer)}
      links={<ContactLinks phone={phone} address={address} isNewLook={isNewLook} />}
      closeLabel={t("ui.close")}
      returnTo={returnTo}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      footer={
        canEdit || newJob ? (
          <>
            {canEdit ? (
              <Button
                variant="secondary"
                size="sm"
                disabled={!card}
                onClick={() => setEditing(card ?? null)}
              >
                {t("customers.edit")}
              </Button>
            ) : null}
            {newJob ? (
              <Button
                size="sm"
                icon="plus"
                onClick={() => newJob({ businessId, phone, name, address })}
              >
                {newJobText(customer)}
              </Button>
            ) : null}
          </>
        ) : undefined
      }
    >
      <Numbers jobs={jobs} businessId={businessId} timeZone={timeZone} />
      {isNewLook ? null : (
        <>
          <About {...shown} />
          <DrawerSection
            title={t("customers.drawer.jobs")}
            aside={jobs.pages.length > 0 ? t("customers.drawer.newest") : undefined}
          >
            <Jobs jobs={jobs}>
              <JobRows rows={rowsOf(jobs)} timeZone={timeZone} onOpenJob={onOpenJob} />
            </Jobs>
          </DrawerSection>
        </>
      )}
    </Drawer>
  );
}
