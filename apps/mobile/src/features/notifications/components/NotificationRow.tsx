// One notification: the category's words and the time; unread rows are bold with a dot.
import { colors, space, textStyles } from "@jovi/ui";
import { Pressable, StyleSheet, Text, View } from "react-native";
import type { InboxRow } from "../inbox";

export function NotificationRow({ row, onPress }: { row: InboxRow; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.row}>
      <View style={[styles.dot, row.unread && styles.dotOn]} />
      <Text style={[styles.title, row.unread && styles.bold]}>{row.title}</Text>
      <Text style={[styles.time, row.unread && styles.timeUnread]}>{row.time}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    minHeight: 64,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    backgroundColor: colors.surface,
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
  dotOn: { backgroundColor: colors.accent },
  title: { ...textStyles.body, color: colors.ink, flex: 1 },
  bold: { fontWeight: "600" },
  time: { ...textStyles.callout, color: colors.inkMuted },
  timeUnread: { color: colors.ink },
});
