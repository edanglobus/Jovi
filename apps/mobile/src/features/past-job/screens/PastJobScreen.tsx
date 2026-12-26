// Past job (B314, design 73:4165): a done job's header and read-only note, and its close photo
// card with full size; B316 adds the Money and Timeline cards under it.
import { IconButton, radius, StateCard, space, textStyles, themed } from "@jovi/ui";
import { useRouter } from "expo-router";
import { useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { InvoiceCard } from "../../invoices";
import { ClosePhotoCard } from "../components/ClosePhotoCard";
import { MoneyCard } from "../components/MoneyCard";
import { PhotoFullScreen } from "../components/PhotoFullScreen";
import { ReceiptCard } from "../components/ReceiptCard";
import { TimelineCard } from "../components/TimelineCard";
import { useClosePhotoLink } from "../hooks/use-close-photo-link";
import { useJobMoney } from "../hooks/use-job-money";
import { usePastJob } from "../hooks/use-past-job";
import {
  closePhotoCard,
  fullSizeView,
  pastJobHeader,
  pastJobStateCard,
  photoViewer,
  timelineCard,
} from "../past-job";

export function PastJobScreen({ businessId, jobId }: { businessId: string; jobId: string }) {
  const styles = useStyles();
  const router = useRouter();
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

  const back = (
    <View style={styles.backRow}>
      <IconButton
        icon="chevron-back"
        accessibilityLabel={t("pastJob.back")}
        onPress={() => router.back()}
      />
      <Text style={styles.muted}>{t("pastJob.back")}</Text>
    </View>
  );

  const { job, timeZone } = past;
  if (past.state !== "ready" || !job || !timeZone) {
    const card = pastJobStateCard(past.state === "ready" ? "loading" : past.state);
    return (
      <SafeAreaView style={styles.screen}>
        {back}
        <StateCard
          tone={card.tone}
          title={card.title}
          body={card.body}
          action={card.action ? { label: card.action.label, onPress: tryAgain } : null}
        />
      </SafeAreaView>
    );
  }

  const header = pastJobHeader(job, timeZone);
  const card = closePhotoCard(link.read, timeZone);
  return (
    <SafeAreaView style={styles.screen}>
      {back}
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.head}>
          <Text style={styles.muted}>{header.closedLine}</Text>
          <Text accessibilityRole="header" style={styles.title}>
            {header.title}
          </Text>
        </View>
        <View style={styles.note}>
          <Text style={styles.muted}>{header.note}</Text>
        </View>
        <ClosePhotoCard
          card={card}
          onOpen={() => setViewer((now) => photoViewer(now, { type: "open" }))}
          onImageFailed={link.imageFailed}
          onRetry={link.retry}
        />
        <MoneyCard card={money.card} onRetry={money.retry} />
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
    </SafeAreaView>
  );
}

const useStyles = themed((colors) => ({
  screen: { flex: 1, backgroundColor: colors.legacy.background },
  backRow: { flexDirection: "row", alignItems: "center", gap: space.sm, padding: space.lg },
  content: { gap: space.lg, padding: space.lg },
  head: { gap: space.xs },
  title: { ...textStyles.largeTitle, color: colors.legacy.ink },
  muted: { ...textStyles.callout, color: colors.legacy.inkMuted },
  note: { padding: space.lg, borderRadius: radius.lg, backgroundColor: colors.legacy.warm },
}));
