// Owner job (design S.4 owner-job-given-back-default): one open job's header, and the Status,
// Price and Tech share rows; the Tech share row opens the sheet (S.5). What shows is decided in
// ../owner-job.ts. B198 adds the given-back banner; B311 the Edit job button (design 252:8929), B522 Close job,
// B584 Assign; a job that is done by now is Past job. The other dispatch buttons are another item.
import type { JobDetail, JobPercentPreview } from "@jovi/shared";
import {
  LegacyButton as Button,
  Icon,
  IconButton,
  radius,
  StateCard,
  space,
  textStyles,
  themed,
  useColors,
} from "@jovi/ui";
import { Redirect, useRouter } from "expo-router";
import { useState } from "react";
import { Alert, Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { useSignedIn } from "../../auth";
import { EstimateCard } from "../../estimates";
import { InvoiceCard } from "../../invoices";
import { pastJobRoute } from "../../past-job";
import { whoTakesItRoute } from "../../who-takes-it";
import { TechShareSheet } from "../components/TechShareSheet";
import { useOwnerJob } from "../hooks/use-owner-job";
import {
  closeJobButton,
  editJobButton,
  type JobHolder,
  type OwnerJobRow,
  ownerJobStateCard,
  ownerJobView,
} from "../owner-job";

/** "left": on the way back, where a Redirect would take the page behind this one. */
type Sheet = "shut" | "open" | "left";

export function OwnerJobScreen({ businessId, jobId }: { businessId: string; jobId: string }) {
  const styles = useStyles();
  const owner = useOwnerJob(businessId, jobId);
  const [sheet, setSheet] = useState<Sheet>("shut");

  const { job, share, timeZone, holder } = owner;
  // It closes with a refusal and when an owner gets the job, and doesn't open again by itself.
  if (sheet === "open" && (owner.state !== "ready" || holder === "owner")) setSheet("shut");
  // Before the other reads count: the API refuses the tech share of a closed job.
  if (job?.status === "done" && sheet === "shut") {
    return <Redirect href={pastJobRoute(jobId, businessId)} />;
  }
  const isCanceled = job?.status === "canceled" && sheet === "shut";
  if (isCanceled || owner.state !== "ready" || !job || !share || !timeZone) {
    const state = owner.state === "ready" ? "loading" : owner.state;
    const card = ownerJobStateCard(isCanceled ? "canceled" : state);
    return (
      <SafeAreaView style={styles.screen}>
        <Back />
        <StateCard
          tone={card.tone}
          title={card.title}
          body={card.body}
          action={card.action ? { label: card.action.label, onPress: owner.refetch } : null}
        />
      </SafeAreaView>
    );
  }

  return (
    <OpenJob
      job={job}
      share={share}
      holder={holder}
      timeZone={timeZone}
      sheet={sheet}
      onSheet={setSheet}
    />
  );
}

function Back() {
  const styles = useStyles();
  const router = useRouter();
  return (
    <View style={styles.backRow}>
      <IconButton
        icon="chevron-back"
        accessibilityLabel={t("ownerJob.back")}
        onPress={() => router.back()}
      />
      <Text style={styles.muted}>{t("ownerJob.back")}</Text>
    </View>
  );
}

function OpenJob({
  job,
  share,
  holder,
  timeZone,
  sheet,
  onSheet,
}: {
  job: JobDetail;
  share: JobPercentPreview;
  holder: JobHolder;
  timeZone: string;
  sheet: Sheet;
  onSheet: (sheet: Sheet) => void;
}) {
  const colors = useColors();
  const styles = useStyles();
  const router = useRouter();
  const { id: jobId, businessId } = job;
  const businesses = useSignedIn()?.businesses ?? {};
  const view = ownerJobView(job, share.followPercent, { timeZone, now: new Date() }, holder);
  const edit = editJobButton(job, businesses);
  const close = closeJobButton(job, businesses);
  const assign = whoTakesItRoute(job, businessId, businesses);
  return (
    <SafeAreaView style={styles.screen}>
      <Back />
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
            <Icon name="undo" color={colors.legacy.warning} />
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
              onPress={row.opens ? () => onSheet("open") : undefined}
            />
          ))}
        </View>
        <EstimateCard businessId={businessId} jobId={jobId} status={job.status} />
        <InvoiceCard businessId={businessId} job={job} />
        {assign ? (
          <Button
            variant="accent"
            label={t("whoTakesIt.assign")}
            onPress={() => router.push(assign)}
          />
        ) : null}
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
      {sheet === "open" ? (
        <TechShareSheet
          businessId={businessId}
          jobId={jobId}
          saved={share}
          onClose={() => onSheet("shut")}
          onLeave={(text) => {
            onSheet("left");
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
  const colors = useColors();
  const styles = useStyles();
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
      {onPress ? <Icon name="chevron-forward" color={colors.legacy.inkMuted} /> : null}
    </Pressable>
  );
}

const useStyles = themed((colors) => ({
  screen: { flex: 1, backgroundColor: colors.legacy.background },
  backRow: { flexDirection: "row", alignItems: "center", gap: space.sm, padding: space.lg },
  content: { gap: space.lg, padding: space.lg },
  head: { gap: space.xs },
  title: { ...textStyles.largeTitle, color: colors.legacy.ink },
  headline: { ...textStyles.headline, color: colors.legacy.ink },
  muted: { ...textStyles.callout, color: colors.legacy.inkMuted },
  card: {
    paddingHorizontal: space.xl,
    borderRadius: radius.xl,
    backgroundColor: colors.legacy.surface,
  },
  row: { flexDirection: "row", alignItems: "center", gap: space.md, paddingVertical: space.lg },
  separated: { borderTopWidth: 1, borderTopColor: colors.legacy.separator },
  grow: { flex: 1, gap: space.xs },
  banner: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: space.md,
    padding: space.lg,
    borderRadius: radius.xl,
    backgroundColor: colors.legacy.warningSoft,
  },
  bannerLine: { ...textStyles.callout, color: colors.legacy.ink },
}));
