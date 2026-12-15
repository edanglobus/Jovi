// A radio row of the Reason prompt (design job-flow, Cancel job / Reason prompt).
import { colors, radius, space, textStyles } from "@jovi/ui";
import { Pressable, StyleSheet, Text, View } from "react-native";

export function ReasonRow({
  label,
  picked,
  onPick,
}: {
  label: string;
  picked: boolean;
  onPick: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: picked }}
      onPress={onPick}
      style={[styles.row, picked && styles.rowOn]}
    >
      <View style={[styles.dot, picked && styles.dotOn]} />
      <Text style={[styles.text, picked && styles.textOn]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: 54,
    flexDirection: "row",
    alignItems: "center",
    gap: space.lg,
    paddingHorizontal: space.xl,
    borderWidth: 1,
    borderRadius: radius.md,
    borderColor: colors.separator,
    backgroundColor: colors.surface,
  },
  rowOn: { borderWidth: 2, borderColor: colors.accent, backgroundColor: colors.accentSoft },
  dot: {
    width: 22,
    height: 22,
    borderRadius: radius.full,
    borderWidth: 2,
    borderColor: colors.inkMuted,
  },
  dotOn: { borderWidth: 0, backgroundColor: colors.accent },
  text: { ...textStyles.body, color: colors.ink, flex: 1 },
  textOn: { ...textStyles.headline },
});
