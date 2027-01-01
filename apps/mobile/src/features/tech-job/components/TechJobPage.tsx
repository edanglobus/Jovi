// The tech's job in the new look (B903, design/v4/servlex-look 9-tech): where to go is the title, then how far it is, what to
// know before going in, and the facts. ../screens/JobScreen reads the job; the two looks stand side by side until B920.
import { type Cents, type JobStatus, type JobWork, jobCopyText } from "@jovi/shared";
import { GroupCard, InfoRow, StepLine } from "@jovi/ui";
import type { ComponentProps } from "react";
import { t } from "../../../i18n";
import { EstimateCard } from "../../estimates";
import { FactsToCopy, JobFrame, jobLine, useContactTiles } from "../../job-page";
import { NextTimeCard } from "../../next-time-note";
import { AlertRow } from "../../shell";
import { useKeeps } from "../hooks/use-keeps";
import { beforeRows, placeOf, techFacts } from "../tech-job-page";
import { phoneZone } from "../when";
import { JobActions } from "./JobActions";
import { NotToldCard } from "./NotToldCard";
import { StepFooter } from "./StepFooter";

type Props = {
  work: JobWork;
  /** Where the tech is: a saved move's status wins over the job's own. */
  status: JobStatus;
  /** A move that waits on the phone. */
  pending: { title: string; body: string } | null;
  /** The customer got no message that the tech is on the way. */
  isNotTold: boolean;
  businessName: string | null;
  /** Only a person in several businesses needs to know whose job it is. */
  hasBusinesses: boolean;
  footer: ComponentProps<typeof StepFooter>;
  actions: ComponentProps<typeof JobActions>;
  onNoteRemoved: () => void;
};

export function TechJobPage({ work, status, footer, ...props }: Props) {
  const { job, customer } = work;
  const { address } = job;
  const contact = useContactTiles({ phone: customer.phone, address });
  const place = placeOf(address);
  const keeps = useKeeps(work, status);
  const zone = { timeZone: phoneZone().timeZone, now: new Date() };
  const line = jobLine(status, work.stepTimes ?? [], zone);
  return (
    <JobFrame
      parent={{ label: t("tabs.today"), href: "/today" }}
      title={place.title}
      subtitle={place.rest}
      number={job.number}
      tiles={contact.tiles}
      hasLinkFailed={contact.hasFailed}
      footer={footer.step || footer.notes.length > 0 ? <StepFooter {...footer} /> : undefined}
    >
      {props.pending ? (
        <AlertRow accessible icon="clock" title={props.pending.title} line={props.pending.body} />
      ) : null}
      {line ? <StepLine {...line} /> : null}
      {props.isNotTold ? (
        <NotToldCard customer={customer} businessName={props.businessName} onOpen={contact.open} />
      ) : null}
      <BeforeYouGoIn work={work} />
      <NextTimeCard
        businessId={job.businessId}
        note={work.nextTimeNote}
        timeZone={zone.timeZone}
        onRemoved={props.onNoteRemoved}
      />
      <Facts
        work={work}
        zone={zone}
        keeps={keeps}
        business={props.hasBusinesses ? props.businessName : null}
      />
      <EstimateCard businessId={job.businessId} jobId={job.id} status={status} />
      <JobActions {...props.actions} />
    </JobFrame>
  );
}

function BeforeYouGoIn({ work }: { work: JobWork }) {
  const rows = beforeRows(work);
  if (rows.length === 0) return null;
  return (
    <GroupCard title={t("jobPage.before")}>
      {rows.map(({ key, label, value }) => (
        <InfoRow key={key} label={label} value={value} />
      ))}
    </GroupCard>
  );
}

function Facts({
  work,
  zone,
  keeps,
  business,
}: {
  work: JobWork;
  zone: { timeZone: string; now: Date };
  keeps: Cents | null;
  business: string | null;
}) {
  const { job, jobType, customer } = work;
  const { phone, name } = customer;
  const { number, scheduledAt, address } = job;
  const { timeZone } = zone;
  const all = { jobType: jobType.name, number, scheduledAt, timeZone, name, phone, address };
  const whose = business
    ? [{ key: "business", label: t("jobPage.business"), value: business }]
    : [];
  return (
    <FactsToCopy
      rows={[...techFacts(work, zone, keeps), ...whose]}
      phone={phone}
      address={address}
      all={jobCopyText(all)}
    />
  );
}
