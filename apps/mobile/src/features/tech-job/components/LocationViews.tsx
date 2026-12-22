// Permissions / Location / Prompt and Location / Denied (design new-account-access-and-roles),
// shown in place of the job on "On the way". The decisions are in ../status-point.ts.
import { LegacyButton as Button, colors, radius, space, textStyles } from "@jovi/ui";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { type TextKey, t } from "../../../i18n";

const rows: { title: TextKey; body: TextKey }[] = [
  { title: "techJob.location.onlyJobs", body: "techJob.location.onlyJobsBody" },
  { title: "techJob.location.turnOff", body: "techJob.location.turnOffBody" },
];

interface ExplainerProps {
  busy: boolean;
  onAnswer: (answer: "continue" | "not_now") => void;
}

export function LocationExplainer({ busy, onAnswer }: ExplainerProps) {
  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.top}>
        <Text accessibilityRole="header" style={styles.title}>
          {t("techJob.location.title")}
        </Text>
        <Text style={styles.body}>{t("techJob.location.body")}</Text>
        <View style={styles.mark} accessibilityElementsHidden importantForAccessibility="no">
          <Text style={styles.markText}>➤</Text>
        </View>
        <View style={styles.group}>
          {rows.map((row, index) => (
            <View key={row.title} style={[styles.row, index > 0 && styles.rowLine]}>
              <Text style={styles.rowTitle}>{t(row.title)}</Text>
              <Text style={styles.rowBody}>{t(row.body)}</Text>
            </View>
          ))}
        </View>
      </View>
      <View style={styles.buttons}>
        <Button
          variant="tinted"
          label={t("techJob.location.notNow")}
          disabled={busy}
          onPress={() => onAnswer("not_now")}
        />
        <Button
          variant="accent"
          label={t("techJob.location.continue")}
          loading={busy}
          onPress={() => onAnswer("continue")}
        />
      </View>
    </SafeAreaView>
  );
}

export function LocationDenied({
  onAnswer,
}: {
  onAnswer: (answer: "continue_without" | "open_settings") => void;
}) {
  const openSettings = () => onAnswer("open_settings");
  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.top}>
        <Text accessibilityRole="header" style={styles.title}>
          {t("techJob.location.offTitle")}
        </Text>
        <Text style={styles.body}>{t("techJob.location.offBody")}</Text>
        <View style={styles.warning}>
          <Text
            style={styles.warningMark}
            accessibilityElementsHidden
            importantForAccessibility="no"
          >
            ⚠
          </Text>
          <View style={styles.words}>
            <Text style={styles.rowTitle}>{t("techJob.location.offWarning")}</Text>
            <Text style={styles.rowBody}>{t("techJob.location.offWarningBody")}</Text>
          </View>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("techJob.location.settingsRow")}
          onPress={openSettings}
          style={[styles.group, styles.settingsRow]}
        >
          <View style={styles.words}>
            <Text style={styles.rowTitle}>{t("techJob.location.settingsRow")}</Text>
            <Text style={styles.rowBody}>{t("techJob.location.settingsPath")}</Text>
          </View>
          <Text style={styles.chevron}>›</Text>
        </Pressable>
      </View>
      <View style={styles.buttons}>
        <Button
          variant="tinted"
          label={t("techJob.location.continueWithout")}
          onPress={() => onAnswer("continue_without")}
        />
        <Button
          variant="accent"
          label={t("techJob.location.openSettings")}
          onPress={openSettings}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    justifyContent: "space-between",
    padding: space.xxl,
    backgroundColor: colors.background,
  },
  top: { gap: space.xl, paddingTop: space.xxxl },
  title: { ...textStyles.title1, color: colors.ink },
  body: { ...textStyles.callout, color: colors.inkMuted },
  mark: {
    width: 64,
    height: 64,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.accentSoft,
  },
  markText: { ...textStyles.title2, color: colors.ink },
  group: {
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.separator,
    backgroundColor: colors.surface,
  },
  row: { gap: space.xs, padding: space.lg },
  rowLine: { borderTopWidth: 1, borderTopColor: colors.separator },
  rowTitle: { ...textStyles.body, color: colors.ink },
  rowBody: { ...textStyles.callout, color: colors.inkMuted },
  warning: {
    flexDirection: "row",
    gap: space.md,
    padding: space.lg,
    borderRadius: radius.lg,
    backgroundColor: colors.warningSoft,
  },
  warningMark: { ...textStyles.headline, color: colors.warning },
  words: { flex: 1, gap: space.xs },
  settingsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    padding: space.lg,
    minHeight: 44,
  },
  chevron: { ...textStyles.title2, color: colors.ink },
  buttons: { gap: space.sm },
});
