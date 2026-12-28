// A closed job in the new look (B902): the page of the open job, with what is left to do on it. ../screens/PastJobScreen
// reads it; the two looks stand side by side until B920.
import type { JobDetail } from "@jovi/shared";
import { Button, FactRows, FormNote, GroupCard, HistoryLine, StepLine } from "@jovi/ui";
import { type ReactElement, useState } from "react";
import { t } from "../../../i18n";
import { useSignedIn } from "../../auth";
import { InvoiceCard } from "../../invoices";
import {
  JobFrame,
  type JobTab,
  jobLine,
  stepTimes,
  useContactFacts,
  useContactTiles,
  type Zone,
} from "../../job-page";
import { ReadNote } from "../../shell";
import { ThanksCard } from "../../thanks";
import { closedFacts, closedHistory, closedLine, closedZone, partsRows } from "../closed-job-tabs";
import type { useJobMoney } from "../hooks/use-job-money";
import { pastJobHeader } from "../past-job";
import { QuestionCard } from "./QuestionCard";
import { ReceiptCard } from "./ReceiptCard";

type Props = {
  businessId: string;
  job: JobDetail;
  timeZone: string;
  money: ReturnType<typeof useJobMoney>;
  photo: ReactElement;
  hasNoPhoto: boolean;
  /** null: this person can't change a closed job's amount. */
  onFix: (() => void) | null;
};

export function ClosedJobTabs(props: Props) {
  const { job, timeZone, onFix } = props;
  const [tab, setTab] = useState<JobTab>("job");
  const { phone, address } = job.customer ?? {};
  const contact = useContactTiles({ phone, address });
  return (
    <JobFrame
      parent={{ label: t("tabs.jobs"), href: "/jobs" }}
      title={pastJobHeader(job, timeZone).title}
      subtitle={closedLine(job, { timeZone, now: new Date() })}
      tiles={[
        ...contact.tiles,
        { label: t("jobPage.photos"), icon: "camera", onPress: () => setTab("parts") },
      ]}
      hasLinkFailed={contact.hasFailed}
      tabs={{ open: tab, onOpen: setTab }}
      footer={
        onFix ? (
          <Button variant="secondary" onPress={onFix}>
            {t("pastJob.fix")}
          </Button>
        ) : undefined
      }
    >
      <Content {...props} tab={tab} zone={closedZone(job, timeZone)} />
    </JobFrame>
  );
}

function Content({ tab, zone, ...props }: Props & { tab: JobTab; zone: Zone }) {
  const { job, money } = props;
  switch (tab) {
    case "job":
      return <JobContent {...props} zone={zone} />;
    case "money":
      return <MoneyContent {...props} />;
    case "parts":
      return <PartsContent {...props} />;
    case "history":
      return <HistoryLine events={closedHistory(job, money.receiptSentAt, zone)} />;
  }
}

function JobContent({ businessId, job, timeZone, onFix, zone }: Props & { zone: Zone }) {
  const me = useSignedIn()?.userId ?? null;
  const { phone, address } = job.customer ?? {};
  // A done job's details are not sent to anyone any more: its rows copy one by one.
  const contact = useContactFacts({ phone, address, all: null });
  const line = jobLine(job.status, stepTimes(job.timeline), zone);
  return (
    <>
      {onFix ? null : <FormNote>{t("pastJob.readOnly")}</FormNote>}
      <QuestionCard businessId={businessId} jobId={job.id} />
      {line ? <StepLine {...line} /> : null}
      <ThanksCard businessId={businessId} job={job} timeZone={timeZone} />
      <FactRows rows={[...closedFacts(job, zone, me), ...contact.rows]} />
    </>
  );
}

function MoneyContent({ businessId, job, timeZone, money }: Props) {
  const { card } = money;
  return (
    <>
      {card.kind === "money" ? (
        <>
          <FactRows
            rows={card.rows.map((row, at) => ({
              // Two parts rows read the same when the tech and the business share a name.
              key: `${at} ${row.label}`,
              ...row,
              isTotal: at === card.rows.length - 1,
            }))}
          />
          {card.told ? <GroupCard note={card.told} /> : null}
        </>
      ) : (
        <MoneyNote money={money} />
      )}
      <InvoiceCard businessId={businessId} job={job} />
      <ReceiptCard businessId={businessId} job={job} timeZone={timeZone} />
    </>
  );
}

function PartsContent({ money, photo, hasNoPhoto }: Props) {
  const parts = money.data ? partsRows(money.data) : [];
  return (
    <>
      {parts.length > 0 ? <FactRows rows={parts} /> : null}
      {money.data && parts.length === 0 ? (
        <GroupCard title={t("jobPage.parts")} note={t("jobPage.noParts")} />
      ) : null}
      {money.data ? null : <MoneyNote money={money} />}
      {hasNoPhoto ? <GroupCard title={t("jobPage.photos")} note={t("jobPage.noPhoto")} /> : photo}
    </>
  );
}

function MoneyNote({ money: { card, retry } }: Pick<Props, "money">) {
  if (card.kind === "money") return null;
  return (
    <ReadNote
      text={card.message}
      retry={card.kind === "failed" ? { label: card.retry, onPress: retry } : undefined}
    />
  );
}
