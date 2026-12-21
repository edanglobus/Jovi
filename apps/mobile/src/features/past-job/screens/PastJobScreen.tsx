// Past job (B314, design 73:4165): a done job's header and read-only note, and its close photo
// card with full size. The rest of the design (money, parts, timeline) is a later row.
import { colors, IconButton, radius, StateCard, space, textStyles } from "@jovi/ui";
import { useRouter } from "expo-router";
import { useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { ClosePhotoCard } from "../components/ClosePhotoCard";
import { PhotoFullScreen } from "../components/PhotoFullScreen";
import { useClosePhotoLink } from "../hooks/use-close-photo-link";
import { usePastJob } from "../hooks/use-past-job";
import {
  closePhotoCard,
  fullSizeView,
  pastJobHeader,
  pastJobStateCard,
  photoViewer,
} from "../past-job";

export function PastJobScreen({ businessId, jobId }: { businessId: string; jobId: string }) {
  const router = useRouter();
  const past = usePastJob(businessId, jobId);
  const link = useClosePhotoLink(businessId, jobId);
  const [viewer, setViewer] = useState({ open: false, zoom: 1 });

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
          action={
            card.action
              ? { label: card.action.label, variant: "accent", onPress: past.refetch }
              : null
          }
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

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  backRow: { flexDirection: "row", alignItems: "center", gap: space.sm, padding: space.lg },
  content: { gap: space.lg, padding: space.lg },
  head: { gap: space.xs },
  title: { ...textStyles.largeTitle, color: colors.ink },
  muted: { ...textStyles.callout, color: colors.inkMuted },
  note: { padding: space.lg, borderRadius: radius.lg, backgroundColor: colors.warm },
});
