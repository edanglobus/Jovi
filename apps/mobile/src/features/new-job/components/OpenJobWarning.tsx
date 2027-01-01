// The phone already has an open job (409 open_job_exists): they may still make one (F1).
import { tokens } from "@jovi/shared";
import { radius, space, themed } from "@jovi/ui";
import { Text, View } from "react-native";

export function OpenJobWarning({ title, body }: { title: string; body?: string }) {
  const styles = useStyles();
  return (
    <View
      style={[styles.card, !body && styles.slim]}
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
    >
      <Text style={body ? styles.title : styles.only}>{title}</Text>
      {body ? <Text style={styles.body}>{body}</Text> : null}
    </View>
  );
}

const useStyles = themed((colors) => ({
  card: {
    gap: space.sm,
    padding: space.lg,
    borderRadius: radius.lg,
    backgroundColor: colors.status.warningBg,
  },
  slim: { paddingVertical: space.md },
  only: { ...tokens.text.bodySmall, fontWeight: "600", color: colors.text.primary },
  title: { ...tokens.text.body, fontWeight: "600", color: colors.text.primary },
  body: { ...tokens.text.bodySmall, color: colors.text.tertiary },
}));
