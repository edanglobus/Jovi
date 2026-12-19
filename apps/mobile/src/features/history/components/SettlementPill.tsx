// Open (blue) or Closed (green) pill of a month (design History / Default). Same look as the
// customer card's status pill; move both to @jovi/ui with the Figma badge when a third one comes.
import type { HistoryMonth } from "@jovi/shared";
import { colors, radius, space, textStyles } from "@jovi/ui";
import { StyleSheet, Text, View } from "react-native";

const looks: Record<HistoryMonth["settlement"], { fill: string; dot: string }> = {
  open: { fill: colors.accentSoft, dot: colors.accent },
  closed: { fill: colors.successSoft, dot: colors.success },
};

export function SettlementPill({
  settlement,
  label,
}: {
  settlement: HistoryMonth["settlement"];
  label: string;
}) {
  const look = looks[settlement];
  return (
    <View style={[styles.pill, { backgroundColor: look.fill }]}>
      <View style={[styles.dot, { backgroundColor: look.dot }]} />
      <Text style={styles.text}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    borderRadius: radius.full,
  },
  dot: { width: space.sm, height: space.sm, borderRadius: radius.full },
  text: { ...textStyles.subhead, color: colors.ink },
});
