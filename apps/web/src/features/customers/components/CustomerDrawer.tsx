// The customer beside the table in the shared side panel (B469, design/v4/side-panel/web-customer.png):
// what they spent, how to reach them and every job. A job opens in the same place (`JobPanel`).
import { type CustomerCard, callUrl } from "@jovi/shared";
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
  TextLink,
} from "@jovi/ui/web";
import { useState } from "react";
import { personName, t } from "../../../i18n";
import { headStatus } from "../../jobs";
import { ContactLinks, phoneText, useNow, useOpenNewJob } from "../../ui";
import {
  type DrawerCustomer,
  doneAmount,
  jobRowLine,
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

function Jobs({
  jobs,
  timeZone,
  onOpenJob,
}: {
  jobs: CustomerJobsView;
  timeZone: string;
  onOpenJob: (jobId: string) => void;
}) {
  const now = useNow();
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
  const rows = jobs.pages.flatMap((page) => page.items);
  if (rows.length === 0) return <DrawerNote>{t("customers.drawer.noJobs")}</DrawerNote>;
  return (
    <>
      {jobs.state === "stale" ? (
        <DrawerNote role="alert" action={retry(jobs.onRetry)}>
          {t("customers.stale")}
        </DrawerNote>
      ) : null}
      {/* The notes keep their line breaks. */}
      <div className="whitespace-pre-line">
        <DrawerPeople>
          {rows.map((job) => (
            <DrawerOpenRow
              key={job.id}
              title={job.jobType.name}
              line={jobRowLine(job, timeZone, now)}
              amount={doneAmount(job)}
              // The money of a job says it is done: only another status is said.
              badge={
                job.status === "done" && job.amountCents !== null ? undefined : headStatus(job)
              }
              onOpen={() => onOpenJob(job.id)}
            />
          ))}
        </DrawerPeople>
      </div>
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
  onClose,
}: Props) {
  const openNewJob = useOpenNewJob();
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
  return (
    <Drawer
      open
      modal={false}
      subject={customer.id}
      eyebrow={t("customers.drawer.eyebrow")}
      title={nameText(customer)}
      links={<ContactLinks phone={phone} address={address} />}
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
      <Details customer={customer} card={card} />
      {onRetryCard ? (
        <DrawerSection>
          <DrawerNote role="alert" action={retry(onRetryCard)}>
            {t("customers.drawer.cardError")}
          </DrawerNote>
        </DrawerSection>
      ) : null}
      <Properties properties={card?.properties ?? []} />
      <DrawerSection
        title={t("customers.drawer.jobs")}
        aside={jobs.pages.length > 0 ? t("customers.drawer.newest") : undefined}
      >
        <Jobs jobs={jobs} timeZone={timeZone} onOpenJob={onOpenJob} />
      </DrawerSection>
    </Drawer>
  );
}
