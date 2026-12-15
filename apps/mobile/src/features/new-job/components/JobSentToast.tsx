// "Job sent · Offered to 3 · waiting" on Today (design owner-companion-new-job, Today / Job sent).
// Undo is left out: what it does is a product call (spec, needs Edan).
import { colors, radius, space, textStyles } from "@jovi/ui";
import { useSyncExternalStore } from "react";
import { StyleSheet, Text, View } from "react-native";
import { t } from "../../../i18n";
import { sentToast } from "../sent-toast";

export function JobSentToast() {
  const text = useSyncExternalStore(sentToast.listen, sentToast.read);
  if (!text) return null;
  return (
    <View style={styles.toast} accessibilityLiveRegion="polite" accessibilityRole="alert">
      <Text style={styles.check}>{t("newJob.sent.icon")}</Text>
      <Text style={styles.text}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  toast: {
    position: "absolute",
    start: space.xl,
    end: space.xl,
    bottom: space.xl,
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    padding: space.lg,
    borderRadius: radius.lg,
    backgroundColor: colors.ink,
  },
  check: { ...textStyles.headline, color: colors.success },
  text: { ...textStyles.callout, color: colors.surface, flex: 1 },
});
