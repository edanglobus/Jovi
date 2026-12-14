// The phone already has an open job (409 open_job_exists): the owner may still create one (F1).
import { colors, radius, space, textStyles } from "@jovi/ui";
import { StyleSheet, Text, View } from "react-native";
import { t } from "../../../i18n";

export function OpenJobWarning({ name }: { name: string | null }) {
  return (
    <View style={styles.card} accessibilityRole="alert" accessibilityLiveRegion="polite">
      <Text style={styles.title}>
        {t("newJob.openJob.title", { name: name ?? t("newJob.openJob.someone") })}
      </Text>
      <Text style={styles.body}>{t("newJob.openJob.body")}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: space.sm,
    padding: space.lg,
    borderRadius: radius.lg,
    backgroundColor: colors.warningSoft,
  },
  title: { ...textStyles.headline, color: colors.ink },
  body: { ...textStyles.callout, color: colors.inkMuted },
});
