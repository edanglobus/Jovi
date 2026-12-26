// The phone already has an open job (409 open_job_exists): they may still make one (F1).
import { radius, space, textStyles, themed } from "@jovi/ui";
import { Text, View } from "react-native";

export function OpenJobWarning({ title, body }: { title: string; body: string }) {
  const styles = useStyles();
  return (
    <View style={styles.card} accessibilityRole="alert" accessibilityLiveRegion="polite">
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.body}>{body}</Text>
    </View>
  );
}

const useStyles = themed((colors) => ({
  card: {
    gap: space.sm,
    padding: space.lg,
    borderRadius: radius.lg,
    backgroundColor: colors.legacy.warningSoft,
  },
  title: { ...textStyles.headline, color: colors.legacy.ink },
  body: { ...textStyles.callout, color: colors.legacy.inkMuted },
}));
