// A closed job in the new look (B902): the page of the open job, with what is left to do on it. ../screens/PastJobScreen
// reads it; the two looks stand side by side until B920.
import type { ClosedJobMoney, JobDetail } from "@jovi/shared";
import { FactRows, FormNote, GroupCard, HistoryLine, StepLine, space } from "@jovi/ui";
import { type ReactElement, useState } from "react";
import { StyleSheet, View } from "react-native";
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
import { canSetSource, SourceChoices, sourceFact, useJobSource } from "../../job-source";
import type { PaidNote } from "../../not-paid";
import { ReadNote } from "../../shell";
import { ThanksCard } from "../../thanks";
import {
  closedFacts,
  closedHistory,
  closedSubtitle,
  closedZone,
  partsRows,
  toldFact,
} from "../closed-job-tabs";
import type { useJobMoney } from "../hooks/use-job-money";
import { pastJobHeader } from "../past-job";
import { ActionButton, type ClosedAction } from "./MoneyCard";
import { OwedCard } from "./OwedCard";
import { QuestionCard } from "./QuestionCard";
import { ReceiptCard } from "./ReceiptCard";
import { SaidNote } from "./SaidNote";

type Props = {
  businessId: string;
  job: JobDetail;
  timeZone: string;
  money: ReturnType<typeof useJobMoney>;
  /** What Mark paid said. */
  note: PaidNote | null;
  photo: ReactElement;
  hasNoPhoto: boolean;
  /** null: this person has nothing to do on it. */
  action: ClosedAction | null;
};

export function ClosedJobTabs(props: Props) {
  const { businessId, job, timeZone, action } = props;
  const zone = { timeZone, now: new Date() };
  const [tab, setTab] = useState<JobTab>("job");
  const { phone, address } = job.customer ?? {};
  const contact = useContactTiles({ phone, address });
  // Mark paid is the next step, so it is on every tab. Fixing the amount is rare: it stands with the money.
  const button = action && (action.isMain || tab === "money") ? action : null;
  return (
    <JobFrame
      parent={{ label: t("tabs.jobs"), href: "/jobs" }}
      title={pastJobHeader(job, timeZone).title}
      subtitle={closedSubtitle(job, zone)}
      top={job.notPaid ? <OwedCard businessId={businessId} job={job} zone={zone} /> : null}
      tiles={[
        ...contact.tiles,
        { label: t("jobPage.photos"), icon: "camera", onPress: () => setTab("parts") },
      ]}
      hasLinkFailed={contact.hasFailed}
      tabs={{ open: tab, onOpen: setTab }}
      footer={button ? <ActionButton action={button} /> : undefined}
    >
      <SaidNote note={props.note} />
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

function JobContent({ businessId, job, timeZone, action, zone }: Props & { zone: Zone }) {
  const signedIn = useSignedIn();
  const me = signedIn?.userId ?? null;
  const canSource = canSetSource(signedIn?.businesses[businessId] ?? []);
  const source = useJobSource(businessId, job.id, job.leadSource);
  const { phone, address } = job.customer ?? {};
  // A done job's details are not sent to anyone any more: its rows copy one by one.
  const contact = useContactFacts({ phone, address, all: null });
  const line = jobLine(job.status, stepTimes(job.timeline), zone);
  return (
    <>
      {action || job.status === "canceled" ? null : <FormNote>{t("pastJob.readOnly")}</FormNote>}
      <QuestionCard businessId={businessId} jobId={job.id} />
      {line ? <StepLine {...line} /> : null}
      <ThanksCard businessId={businessId} job={job} timeZone={timeZone} />
      <FactRows
        rows={[
          ...closedFacts(canSource ? { ...job, leadSource: null } : job, zone, me),
          ...contact.rows,
          ...(canSource ? [sourceFact(source)] : []),
        ]}
      />
      {canSource ? <SourceChoices source={source} /> : null}
    </>
  );
}

function MoneyContent({ businessId, job, timeZone, money }: Props) {
  const { card } = money;
  // Nothing was paid, and there is nothing to bill.
  if (job.status === "canceled") return <FactRows rows={[toldFact(job)]} />;
  return (
    <>
      {card.kind === "money" ? (
        <>
          {card.lined ? (
            <LinedMoney lined={card.lined} />
          ) : (
            <FactRows
              rows={card.rows.map((row, at) => ({
                // Two parts rows read the same when the tech and the business share a name.
                key: `${at} ${row.label}`,
                ...row,
                isTotal: at === card.rows.length - 1,
              }))}
            />
          )}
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

/** What the customer paid as the receipt says it, then what only the business sees (B1010). */
const LinedMoney = ({ lined: { paid, split, note } }: { lined: ClosedJobMoney }) => (
  <>
    <FactRows rows={paid} />
    <View style={styles.split}>
      <GroupCard title={t("jobPage.split.title")} />
      <FactRows rows={split} />
      {note ? <FormNote>{note}</FormNote> : null}
    </View>
  </>
);

function PartsContent({ job, money, photo, hasNoPhoto }: Props) {
  const parts = money.data ? partsRows(money.data) : [];
  const isCanceled = job.status === "canceled";
  return (
    <>
      {parts.length > 0 ? <FactRows rows={parts} /> : null}
      {money.data && parts.length === 0 ? (
        <GroupCard title={t("jobPage.parts")} note={t("jobPage.noParts")} />
      ) : null}
      {job.notPaid ? (
        <GroupCard title={t("jobPage.parts")} note={t("jobPage.partsNotPaid")} />
      ) : null}
      {isCanceled ? <GroupCard title={t("jobPage.parts")} note={t("jobPage.noParts")} /> : null}
      {money.data || isCanceled ? null : <MoneyNote money={money} />}
      {hasNoPhoto || isCanceled ? (
        <GroupCard title={t("jobPage.photos")} note={t("jobPage.noPhoto")} />
      ) : (
        photo
      )}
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

const styles = StyleSheet.create({ split: { gap: space.sm } });
