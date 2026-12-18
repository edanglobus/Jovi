// One pick from a few words (lead source, payment method, who paid). Tapping the picked one clears it.

import { Pressable, StyleSheet, Text, View } from "react-native";
import { colors, radius, space, textStyles } from "../tokens";

export interface Choice<T extends string> {
  value: T;
  label: string;
}

export function ChoiceChips<T extends string>({
  label,
  choices,
  picked,
  onPick,
  error,
  disabled = false,
}: {
  label: string;
  choices: readonly Choice<T>[];
  picked: T | null;
  onPick: (value: T | null) => void;
  error?: string | undefined;
  /** Read-only: the pick shows but taps do nothing (e.g. after it was sent). */
  disabled?: boolean;
}) {
  return (
    <View style={styles.wrap} accessibilityRole="radiogroup" accessibilityLabel={label}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.row}>
        {choices.map((choice) => {
          const on = choice.value === picked;
          return (
            <Pressable
              key={choice.value}
              accessibilityRole="radio"
              accessibilityState={{ checked: on, disabled }}
              disabled={disabled}
              onPress={() => onPick(on ? null : choice.value)}
              style={[styles.chip, on && styles.chipOn]}
            >
              <Text style={[styles.chipText, on && styles.chipTextOn]}>{choice.label}</Text>
            </Pressable>
          );
        })}
      </View>
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.sm },
  label: { ...textStyles.subhead, color: colors.inkMuted },
  row: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  chip: {
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: space.lg,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.separator,
    backgroundColor: colors.surface,
  },
  chipOn: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
  chipText: { ...textStyles.callout, color: colors.ink },
  chipTextOn: { color: colors.accent },
  error: { ...textStyles.footnote, color: colors.danger },
});
