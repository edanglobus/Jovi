// The phone already has an open job (409 open_job_exists): they may still make one (F1).
import { colors, radius, space, textStyles } from "@jovi/ui";
import { StyleSheet, Text, View } from "react-native";

export function OpenJobWarning({ title, body }: { title: string; body: string }) {
  return (
    <View style={styles.card} accessibilityRole="alert" accessibilityLiveRegion="polite">
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.body}>{body}</Text>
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
