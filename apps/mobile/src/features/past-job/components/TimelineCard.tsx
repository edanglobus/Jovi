// Timeline card (design 73:4165): status changes oldest first, blue dot, time on the right.
import { radius, space, textStyles, themed } from "@jovi/ui";
import { Text, View } from "react-native";
import type { TimelineLine } from "../past-job";

export function TimelineCard({
  card,
}: {
  card: { title: string; subtitle: string; lines: TimelineLine[] };
}) {
  const styles = useStyles();
  return (
    <View style={styles.card}>
      <Text style={styles.headline}>{card.title}</Text>
      <Text style={styles.muted}>{card.subtitle}</Text>
      {card.lines.map((line, index) => (
        // Two lines may read the same, so the place keeps keys apart.
        // biome-ignore lint/suspicious/noArrayIndexKey: the list never reorders
        <View key={index} style={styles.row}>
          <View style={styles.dot} />
          <Text style={styles.label}>{line.label}</Text>
          <Text style={styles.time}>{line.time}</Text>
        </View>
      ))}
    </View>
  );
}

const useStyles = themed((colors) => ({
  card: {
    gap: space.sm,
    padding: space.lg,
    borderRadius: radius.xl,
    backgroundColor: colors.legacy.surface,
  },
  row: { flexDirection: "row", alignItems: "center", gap: space.sm },
  dot: { width: 8, height: 8, borderRadius: radius.full, backgroundColor: colors.legacy.accent },
  headline: { ...textStyles.headline, color: colors.legacy.ink },
  muted: { ...textStyles.callout, color: colors.legacy.inkMuted },
  label: { ...textStyles.body, color: colors.legacy.ink, flex: 1 },
  time: { ...textStyles.footnote, color: colors.legacy.inkMuted },
}));
