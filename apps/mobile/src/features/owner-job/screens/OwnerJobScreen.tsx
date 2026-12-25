// Owner job (design S.4 owner-job-given-back-default): one open job's header, and the Status,
// Price and Tech share rows; the Tech share row opens the sheet (S.5). What shows is decided in
// ../owner-job.ts. B198 adds the given-back banner; B311 the Edit job button (design 252:8929), B522 Close job;
// the dispatch buttons are another item.
import {
  LegacyButton as Button,
  colors,
  Icon,
  IconButton,
  radius,
  StateCard,
  space,
  textStyles,
} from "@jovi/ui";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { useSignedIn } from "../../auth";
import { EstimateCard } from "../../estimates";
import { TechShareSheet } from "../components/TechShareSheet";
import { useOwnerJob } from "../hooks/use-owner-job";
import {
  closeJobButton,
  editJobButton,
  type OwnerJobRow,
  ownerJobStateCard,
  ownerJobView,
} from "../owner-job";

export function OwnerJobScreen({ businessId, jobId }: { businessId: string; jobId: string }) {
  const router = useRouter();
  const owner = useOwnerJob(businessId, jobId);
  const signedIn = useSignedIn();
  const [sheetOpen, setSheetOpen] = useState(false);

  const back = (
    <View style={styles.backRow}>
      <IconButton
        icon="chevron-back"
        accessibilityLabel={t("ownerJob.back")}
        onPress={() => router.back()}
      />
      <Text style={styles.muted}>{t("ownerJob.back")}</Text>
    </View>
  );

  const { job, share, timeZone } = owner;
  if (owner.state !== "ready" || !job || !share || !timeZone) {
    const card = ownerJobStateCard(owner.state === "ready" ? "loading" : owner.state);
    return (
      <SafeAreaView style={styles.screen}>
        {back}
        <StateCard
          tone={card.tone}
          title={card.title}
          body={card.body}
          action={card.action ? { label: card.action.label, onPress: owner.refetch } : null}
        />
      </SafeAreaView>
    );
  }

  const view = ownerJobView(job, share.followPercent, { timeZone, now: new Date() });
  const businesses = signedIn?.businesses ?? {};
  const edit = editJobButton(job, businesses);
  const close = closeJobButton(job, businesses);
  return (
    <SafeAreaView style={styles.screen}>
      {back}
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.head}>
          <Text style={styles.muted}>{view.header}</Text>
          <Text accessibilityRole="header" style={styles.title}>
            {view.jobType}
          </Text>
          {view.customerLine ? <Text style={styles.muted}>{view.customerLine}</Text> : null}
          {view.addedLine ? <Text style={styles.muted}>{view.addedLine}</Text> : null}
        </View>
        {view.givenBack ? (
          <View style={styles.banner}>
            <Icon name="undo" color={colors.warning} />
            <View style={styles.grow}>
              <Text style={styles.headline}>{view.givenBack.title}</Text>
              <Text style={styles.bannerLine}>{view.givenBack.line}</Text>
            </View>
          </View>
        ) : null}
        <View style={styles.card}>
          {view.rows.map((row, index) => (
            <Row
              key={row.key}
              row={row}
              first={index === 0}
              onPress={row.key === "techShare" ? () => setSheetOpen(true) : undefined}
            />
          ))}
        </View>
        <EstimateCard businessId={businessId} jobId={jobId} status={job.status} />
        {close ? (
          <Button
            variant={close.isMain ? "accent" : "outline"}
            label={close.label}
            onPress={() => router.push(close.route)}
          />
        ) : null}
        {edit ? (
          <Button variant="outline" label={edit.label} onPress={() => router.push(edit.route)} />
        ) : null}
      </ScrollView>
      {sheetOpen ? (
        <TechShareSheet
          businessId={businessId}
          jobId={jobId}
          saved={share}
          onClose={() => setSheetOpen(false)}
          onLeave={(text) => {
            setSheetOpen(false);
            Alert.alert(text);
            router.back();
          }}
        />
      ) : null}
    </SafeAreaView>
  );
}

function Row({
  row,
  first,
  onPress,
}: {
  row: OwnerJobRow;
  first: boolean;
  onPress: (() => void) | undefined;
}) {
  const price = row.key === "price";
  return (
    <Pressable
      accessibilityRole={onPress ? "button" : undefined}
      disabled={!onPress}
      onPress={onPress}
      style={[styles.row, !first && styles.separated]}
    >
      <View style={styles.grow}>
        <Text style={styles.headline}>{row.label}</Text>
        <Text style={styles.muted}>{price ? row.hint : row.value}</Text>
      </View>
      {price ? <Text style={styles.headline}>{row.value}</Text> : null}
      {onPress ? <Icon name="chevron-forward" color={colors.inkMuted} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  backRow: { flexDirection: "row", alignItems: "center", gap: space.sm, padding: space.lg },
  content: { gap: space.lg, padding: space.lg },
  head: { gap: space.xs },
  title: { ...textStyles.largeTitle, color: colors.ink },
  headline: { ...textStyles.headline, color: colors.ink },
  muted: { ...textStyles.callout, color: colors.inkMuted },
  card: { paddingHorizontal: space.xl, borderRadius: radius.xl, backgroundColor: colors.surface },
  row: { flexDirection: "row", alignItems: "center", gap: space.md, paddingVertical: space.lg },
  separated: { borderTopWidth: 1, borderTopColor: colors.separator },
  grow: { flex: 1, gap: space.xs },
  banner: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: space.md,
    padding: space.lg,
    borderRadius: radius.xl,
    backgroundColor: colors.warningSoft,
  },
  bannerLine: { ...textStyles.callout, color: colors.ink },
});
