// The customer beside the table in the shared side panel (B469, design/v4/side-panel/web-customer.png):
// what they spent, how to reach them and every job. A job opens in the same place (`JobPanel`).
import { callUrl } from "@jovi/shared";
import {
  Button,
  Drawer,
  type DrawerFact,
  DrawerFacts,
  DrawerNote,
  DrawerOpenRow,
  DrawerPeople,
  DrawerSection,
  DrawerStats,
  TextLink,
} from "@jovi/ui/web";
import { t } from "../../../i18n";
import { headStatus } from "../../jobs";
import { ContactLinks, phoneText, useNow, useOpenNewJob } from "../../ui";
import {
  type DrawerCustomer,
  doneAmount,
  jobLine,
  nameText,
  newJobText,
  statsOf,
} from "../customers";
import type { CustomerJobsView } from "../hooks/use-customers";

type Props = {
  customer: DrawerCustomer | undefined;
  jobs: CustomerJobsView | undefined;
  timeZone: string | null;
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

function Details({ customer }: { customer: DrawerCustomer }) {
  const { phone, lastAddress } = customer;
  const facts: DrawerFact[] = [
    ...(lastAddress ? [{ label: t("jobs.panel.address"), value: lastAddress }] : []),
    {
      label: t("jobs.panel.phone"),
      value: <TextLink href={callUrl(phone)}>{phoneText(phone)}</TextLink>,
    },
  ];
  return (
    <DrawerSection title={t("jobs.panel.details")}>
      <DrawerFacts items={facts} />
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
      <DrawerPeople>
        {rows.map((job) => (
          <DrawerOpenRow
            key={job.id}
            title={job.jobType.name}
            line={jobLine(job, timeZone)}
            amount={doneAmount(job)}
            badge={headStatus(job)}
            onOpen={() => onOpenJob(job.id)}
          />
        ))}
      </DrawerPeople>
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
  canAddJob = false,
  onOpenJob = () => undefined,
  returnTo,
  onClose,
}: Props) {
  const openNewJob = useOpenNewJob();
  if (!customer || !jobs || timeZone === null) return null;
  const { businessId, phone, name, lastAddress: address } = customer;
  return (
    <Drawer
      open
      modal={false}
      subject={customer.id}
      eyebrow={t("customers.drawer.eyebrow")}
      title={nameText(customer)}
      facts={phoneText(phone)}
      links={<ContactLinks phone={phone} address={address} />}
      closeLabel={t("ui.close")}
      returnTo={returnTo}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      footer={
        canAddJob && openNewJob ? (
          <Button
            size="sm"
            icon="plus"
            onClick={() => openNewJob({ businessId, phone, name, address })}
          >
            {newJobText(customer)}
          </Button>
        ) : undefined
      }
    >
      <Numbers jobs={jobs} businessId={businessId} timeZone={timeZone} />
      <Details customer={customer} />
      <DrawerSection
        title={t("customers.drawer.jobs")}
        aside={jobs.pages.length > 0 ? t("customers.drawer.newest") : undefined}
      >
        <Jobs jobs={jobs} timeZone={timeZone} onOpenJob={onOpenJob} />
      </DrawerSection>
    </Drawer>
  );
}
