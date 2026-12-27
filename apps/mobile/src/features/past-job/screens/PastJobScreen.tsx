// Past job (B314, design 73:4165): a done job's header and read-only note, and its close photo
// card with full size; B316 adds the Money and Timeline cards under it.
import { radius, StateCard, space, textStyles, themed } from "@jovi/ui";
import { useRouter } from "expo-router";
import { useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { useSignedIn } from "../../auth";
import { InvoiceCard } from "../../invoices";
import { BackPage } from "../../shell";
import { ThanksCard } from "../../thanks";
import { ClosePhotoCard } from "../components/ClosePhotoCard";
import { ImportedJob } from "../components/ImportedJob";
import { MoneyCard } from "../components/MoneyCard";
import { PhotoFullScreen } from "../components/PhotoFullScreen";
import { QuestionCard } from "../components/QuestionCard";
import { ReceiptCard } from "../components/ReceiptCard";
import { TimelineCard } from "../components/TimelineCard";
import { useClosePhotoLink } from "../hooks/use-close-photo-link";
import { useJobMoney } from "../hooks/use-job-money";
import { usePastJob } from "../hooks/use-past-job";
import { importedJobView } from "../imported-job";
import {
  canFixAmount,
  closePhotoCard,
  fullSizeView,
  pastJobHeader,
  pastJobStateCard,
  photoViewer,
  timelineCard,
} from "../past-job";
import { fixAmountRoute } from "../routes";

export function PastJobScreen({ businessId, jobId }: { businessId: string; jobId: string }) {
  const styles = useStyles();
  const router = useRouter();
  const { bottom } = useSafeAreaInsets();
  const canFix = canFixAmount(useSignedIn()?.businesses[businessId]);
  const past = usePastJob(businessId, jobId);
  const link = useClosePhotoLink(businessId, jobId);
  const money = useJobMoney(businessId, jobId, past.job?.quotedPriceCents ?? null);
  const [viewer, setViewer] = useState({ open: false, zoom: 1 });
  // A refusal closes the open photo: it doesn't open again by itself.
  if (viewer.open && past.state !== "ready")
    setViewer((now) => photoViewer(now, { type: "close" }));
  // The job's access is also its money's and its photo's.
  const tryAgain = () => {
    past.refetch();
    money.retry();
    link.retry();
  };

  const parent = { label: t("tabs.jobs"), href: "/jobs" } as const;
  const { job, timeZone } = past;
  if (past.state !== "ready" || !job || !timeZone) {
    const card = pastJobStateCard(past.state === "ready" ? "loading" : past.state);
    return (
      <BackPage title={t("pastJob.name")} parent={parent}>
        <StateCard
          inline
          tone={card.tone}
          title={card.title}
          body={card.body}
          action={card.action ? { label: card.action.label, onPress: tryAgain } : null}
        />
      </BackPage>
    );
  }

  if (job.imported) {
    const view = importedJobView(job, job.imported, timeZone, new Date());
    return (
      <BackPage title={view.title} subtitle={view.day} parent={parent}>
        <ScrollView contentContainerStyle={{ gap: space.lg, paddingBottom: bottom + space.xxl }}>
          <ImportedJob view={view} />
        </ScrollView>
      </BackPage>
    );
  }

  const header = pastJobHeader(job, timeZone);
  const card = closePhotoCard(link.read, timeZone);
  return (
    <BackPage title={header.title} subtitle={header.closedLine} parent={parent}>
      <ScrollView contentContainerStyle={{ gap: space.lg, paddingBottom: bottom + space.xxl }}>
        {canFix ? null : (
          <View style={styles.note}>
            <Text style={styles.muted}>{header.note}</Text>
          </View>
        )}
        <QuestionCard businessId={businessId} jobId={jobId} />
        <ThanksCard businessId={businessId} job={job} timeZone={timeZone} />
        <ClosePhotoCard
          card={card}
          onOpen={() => setViewer((now) => photoViewer(now, { type: "open" }))}
          onImageFailed={link.imageFailed}
          onRetry={link.retry}
        />
        <MoneyCard
          card={money.card}
          onRetry={money.retry}
          onFix={canFix ? () => router.push(fixAmountRoute(jobId, businessId)) : null}
        />
        <InvoiceCard businessId={businessId} job={job} />
        <ReceiptCard businessId={businessId} job={job} timeZone={timeZone} />
        <TimelineCard card={timelineCard(job, timeZone, money.receiptSentAt)} />
      </ScrollView>
      {viewer.open && link.photo && card.kind === "photo" ? (
        <PhotoFullScreen
          view={fullSizeView(job, link.photo, timeZone)}
          zoom={viewer.zoom}
          onPinch={(scale) => setViewer((now) => photoViewer(now, { type: "pinch", scale }))}
          onClose={() => setViewer((now) => photoViewer(now, { type: "close" }))}
        />
      ) : null}
    </BackPage>
  );
}

const useStyles = themed((colors) => ({
  muted: { ...textStyles.callout, color: colors.legacy.inkMuted },
  note: { padding: space.lg, borderRadius: radius.lg, backgroundColor: colors.legacy.warm },
}));
