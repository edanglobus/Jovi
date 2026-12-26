// Open (blue) or Closed (green) pill of a month (design History / Default). Same look as the
// customer card's status pill; move both to @jovi/ui with the Figma badge when a third one comes.
import type { HistoryMonth } from "@jovi/shared";
import { radius, space, textStyles, themed } from "@jovi/ui";
import { Text, View } from "react-native";

type Pill = Record<HistoryMonth["settlement"], { fill: string; dot: string }>;
const useLooks = themed(
  (colors): Pill => ({
    open: { fill: colors.legacy.accentSoft, dot: colors.legacy.accent },
    closed: { fill: colors.legacy.successSoft, dot: colors.legacy.success },
  }),
);

export function SettlementPill({
  settlement,
  label,
}: {
  settlement: HistoryMonth["settlement"];
  label: string;
}) {
  const styles = useStyles();
  const look = useLooks()[settlement];
  return (
    <View style={[styles.pill, { backgroundColor: look.fill }]}>
      <View style={[styles.dot, { backgroundColor: look.dot }]} />
      <Text style={styles.text}>{label}</Text>
    </View>
  );
}

const useStyles = themed((colors) => ({
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    borderRadius: radius.full,
  },
  dot: { width: space.sm, height: space.sm, borderRadius: radius.full },
  text: { ...textStyles.subhead, color: colors.legacy.ink },
}));
