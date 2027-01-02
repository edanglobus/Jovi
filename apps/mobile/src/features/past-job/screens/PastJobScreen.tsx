// Past job (B314, design 73:4165): a done job's header and read-only note, and its close photo
// card with full size; B316 adds the Money and Timeline cards under it.
import type { JobDetail } from "@jovi/shared";
import { FormNote, GroupCard, NewGroups, space } from "@jovi/ui";
import { useRouter } from "expo-router";
import { type ComponentProps, type ReactElement, useState } from "react";
import { ScrollView } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { useIsNewLook } from "../../appearance";
import { useSignedIn } from "../../auth";
import { InvoiceCard } from "../../invoices";
import { canSetSource, SourceRow, useJobSource } from "../../job-source";
import { MarkJobPaid } from "../../not-paid";
import { BackPage, ReadNote } from "../../shell";
import { ThanksCard } from "../../thanks";
import { ClosedJobTabs } from "../components/ClosedJobTabs";
import { ClosePhotoCard } from "../components/ClosePhotoCard";
import { ImportedJob } from "../components/ImportedJob";
import { MoneyCard } from "../components/MoneyCard";
import { PhotoFullScreen } from "../components/PhotoFullScreen";
import { QuestionCard } from "../components/QuestionCard";
import { ReceiptCard } from "../components/ReceiptCard";
import { SaidNote } from "../components/SaidNote";
import { TimelineCard } from "../components/TimelineCard";
import { useClosePhotoLink } from "../hooks/use-close-photo-link";
import { useClosedAction } from "../hooks/use-closed-action";
import { useJobMoney } from "../hooks/use-job-money";
import { usePastJob } from "../hooks/use-past-job";
import { importedJobView } from "../imported-job";
import {
  closePhotoCard,
  fullSizeView,
  owedCard,
  pastJobHeader,
  pastJobStateCard,
  photoViewer,
  timelineCard,
} from "../past-job";
import { fixAmountRoute } from "../routes";

const PARENT = { label: t("tabs.jobs"), href: "/jobs" } as const;

/** For the lines the customer paid (B1010). */
const namesOf = (job: JobDetail | null | undefined) => ({
  jobName: job?.jobType.name ?? "",
  customerName: job?.customer?.name ?? null,
});

export function PastJobScreen({ businessId, jobId }: { businessId: string; jobId: string }) {
  const router = useRouter();
  const { bottom } = useSafeAreaInsets();
  const past = usePastJob(businessId, jobId);
  const link = useClosePhotoLink(businessId, jobId);
  const money = useJobMoney(businessId, jobId, {
    toldCents: past.job?.quotedPriceCents ?? null,
    hasMoney: past.job?.status !== "canceled",
    ...namesOf(past.job),
  });
  const [viewer, setViewer] = useState({ open: false, zoom: 1 });
  // A refusal closes the open photo: it doesn't open again by itself.
  if (viewer.open && past.state !== "ready")
    setViewer((now) => photoViewer(now, { type: "close" }));
  const left = useClosedAction(businessId, past, () =>
    router.push(fixAmountRoute(jobId, businessId)),
  );
  // The job's access is also its money's and its photo's.
  const tryAgain = () => {
    past.refetch();
    money.retry();
    link.retry();
  };

  const { job, timeZone } = past;
  if (past.state !== "ready" || !job || !timeZone) {
    const card = pastJobStateCard(past.state === "ready" ? "loading" : past.state);
    return (
      <BackPage title={t("pastJob.name")} parent={PARENT}>
        <ReadNote
          isPage
          text={card.title}
          line={card.body ?? undefined}
          isError={card.tone === "danger"}
          retry={card.action ? { label: card.action.label, onPress: tryAgain } : undefined}
        />
      </BackPage>
    );
  }

  if (job.imported) {
    const view = importedJobView(job, job.imported, timeZone, new Date());
    return (
      <InGroups>
        <BackPage title={view.title} subtitle={view.day} parent={PARENT}>
          <ScrollView contentContainerStyle={{ gap: space.lg, paddingBottom: bottom + space.xxl }}>
            <ImportedJob view={view} />
          </ScrollView>
        </BackPage>
      </InGroups>
    );
  }

  const card = closePhotoCard(link.read, timeZone);
  return (
    <>
      <InItsLook
        businessId={businessId}
        job={job}
        timeZone={timeZone}
        money={moneyOf(job, money)}
        note={left.note}
        photo={
          <ClosePhotoCard
            card={card}
            onOpen={() => setViewer((now) => photoViewer(now, { type: "open" }))}
            onImageFailed={link.imageFailed}
            onRetry={link.retry}
          />
        }
        hasNoPhoto={card.kind === "none"}
        action={left.action}
      />
      {viewer.open && link.photo && card.kind === "photo" ? (
        <PhotoFullScreen
          view={fullSizeView(job, link.photo, timeZone)}
          zoom={viewer.zoom}
          onPinch={(scale) => setViewer((now) => photoViewer(now, { type: "pinch", scale }))}
          onClose={() => setViewer((now) => photoViewer(now, { type: "close" }))}
        />
      ) : null}
      {left.paying ? (
        <MarkJobPaid businessId={businessId} job={left.paying} canSend onClose={left.onPaid} />
      ) : null}
    </>
  );
}

/** Not paid yet: what is owed, as there is no split to read. */
const moneyOf = ({ notPaid }: JobDetail, money: Closed["money"]): Closed["money"] =>
  notPaid ? { ...money, card: owedCard(notPaid) } : money;

/** A job from a file has no steps and no split: the same page, with the new look's groups. */
function InGroups({ children }: { children: ReactElement }) {
  return useIsNewLook() ? <NewGroups>{children}</NewGroups> : children;
}

type Closed = ComponentProps<typeof ClosedJobTabs>;

/** The two looks stand side by side until B920 (ADR 0028). */
function InItsLook(props: Closed) {
  return useIsNewLook() ? <ClosedJobTabs {...props} /> : <ClosedJob {...props} />;
}

function ClosedJob({ businessId, job, timeZone, money, note, photo, action }: Closed) {
  const { bottom } = useSafeAreaInsets();
  const header = pastJobHeader(job, timeZone);
  const isCanceled = job.status === "canceled";
  const canSource = canSetSource(useSignedIn()?.businesses[businessId] ?? []);
  const source = useJobSource(businessId, job.id, job.leadSource);
  return (
    <BackPage title={header.title} subtitle={header.closedLine} parent={PARENT}>
      <ScrollView contentContainerStyle={{ gap: space.lg, paddingBottom: bottom + space.xxl }}>
        {action ? null : <FormNote>{header.note}</FormNote>}
        <SaidNote note={note} />
        <QuestionCard businessId={businessId} jobId={job.id} />
        <ThanksCard businessId={businessId} job={job} timeZone={timeZone} />
        {isCanceled ? (
          <FormNote>{job.cancelReason ?? t("status.canceled")}</FormNote>
        ) : (
          <>
            {photo}
            <MoneyCard card={money.card} onRetry={money.retry} action={action} />
            <InvoiceCard businessId={businessId} job={job} />
            <ReceiptCard businessId={businessId} job={job} timeZone={timeZone} />
          </>
        )}
        {canSource ? (
          <GroupCard>
            <SourceRow source={source} empty={t("jobPage.source.none")} />
          </GroupCard>
        ) : null}
        <TimelineCard card={timelineCard(job, timeZone, money.receiptSentAt)} />
      </ScrollView>
    </BackPage>
  );
}
