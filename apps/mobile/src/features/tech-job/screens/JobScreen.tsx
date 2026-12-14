// Job Flow / Job status (design/mobile/job-flow): the address, who to call and one next step
// (F3). The map and route wait on the Maps key (B82); Message waits on customer SMS (B30).
import { Button, colors, radius, space, textStyles } from "@jovi/ui";
import { Linking, Platform, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { errorMessage, t } from "../../../i18n";
import { StateView } from "../components/StateView";
import { useJobWork } from "../hooks/use-job-work";
import { callUrl, directionsUrl, nextStep } from "../work";

export function JobScreen({ businessId, jobId }: { businessId: string; jobId: string }) {
  const { work, move, moved } = useJobWork(businessId, jobId);

  if (!work.data) {
    // A job that is no longer the tech's own active job answers 404 (8.6).
    const gone = work.error && "code" in work.error && work.error.code === "not_found";
    return (
      <SafeAreaView style={styles.screen}>
        {gone ? (
          <Text style={styles.muted}>{t("techJob.noJob")}</Text>
        ) : (
          <StateView
            pending={work.isPending}
            error={work.error}
            onRetry={() => void work.refetch()}
          />
        )}
      </SafeAreaView>
    );
  }

  const { job, jobType, customer } = work.data;
  const step = nextStep(job.status);
  const os = Platform.OS === "ios" ? "ios" : "android";
  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.card}>
        <Text style={styles.label}>{t("techJob.headingTo")}</Text>
        <Text style={styles.address}>{job.address}</Text>
        {job.status === "accepted" || job.status === "on_the_way" || job.status === "arrived" ? (
          <Text style={styles.status}>{t(`techJob.status.${job.status}`)}</Text>
        ) : null}
      </View>
      <View style={[styles.card, styles.bottom]}>
        <Text style={styles.accentLabel}>{t("techJob.yourCustomer")}</Text>
        <Text accessibilityRole="header" style={styles.name}>
          {customer.name ?? customer.phone}
        </Text>
        <Text style={styles.muted}>{jobType.name}</Text>
        <View style={styles.links}>
          <View style={styles.link}>
            <Button
              variant="tinted"
              label={t("techJob.directions")}
              onPress={() => void Linking.openURL(directionsUrl(job.address, os))}
            />
          </View>
          <View style={styles.link}>
            <Button
              variant="tinted"
              label={t("techJob.call")}
              onPress={() => void Linking.openURL(callUrl(customer.phone))}
            />
          </View>
        </View>
        {moved?.kind === "reload" ? <Text style={styles.note}>{t("techJob.moved")}</Text> : null}
        {moved?.kind === "offline" ? (
          <Text style={styles.problem}>{t("techJob.offline")}</Text>
        ) : null}
        {moved?.kind === "failed" ? (
          <Text style={styles.problem}>{errorMessage(moved.error)}</Text>
        ) : null}
        {step ? (
          <Button
            variant="accent"
            label={t(step.label)}
            disabled={step.to === null}
            loading={move.isPending}
            onPress={() => {
              if (step.to) move.mutate(step.to);
            }}
          />
        ) : null}
        {step && step.to === null ? (
          <Text style={styles.note}>{t("techJob.closeSoon")}</Text>
        ) : null}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    justifyContent: "space-between",
    padding: space.lg,
    gap: space.lg,
    backgroundColor: colors.background,
  },
  card: {
    gap: space.sm,
    padding: space.xl,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.separator,
  },
  bottom: { gap: space.md },
  label: { ...textStyles.subhead, color: colors.inkMuted },
  accentLabel: { ...textStyles.subhead, color: colors.accent },
  address: { ...textStyles.headline, color: colors.ink },
  status: { ...textStyles.subhead, color: colors.accent },
  name: { ...textStyles.largeTitle, color: colors.ink },
  muted: { ...textStyles.callout, color: colors.inkMuted },
  links: { flexDirection: "row", gap: space.md },
  link: { flex: 1 },
  note: { ...textStyles.footnote, color: colors.inkMuted, textAlign: "center" },
  problem: { ...textStyles.footnote, color: colors.danger, textAlign: "center" },
});
