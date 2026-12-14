// Close job / Enter amount number pad: digits, "." and delete. What a key does is in
// ../close-form.ts (typeAmount); this only draws the keys.
import { colors, radius, space, textStyles } from "@jovi/ui";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { t } from "../../../i18n";
import type { AmountKey } from "../close-form";

const ROWS: AmountKey[][] = [
  ["1", "2", "3"],
  ["4", "5", "6"],
  ["7", "8", "9"],
  [".", "0", "delete"],
];

export function NumberPad({ onKey }: { onKey: (key: AmountKey) => void }) {
  return (
    <View style={styles.pad}>
      {ROWS.map((row) => (
        <View key={row.join("")} style={styles.row}>
          {row.map((key) => (
            <Pressable
              key={key}
              accessibilityRole="button"
              accessibilityLabel={key === "delete" ? t("close.delete") : key}
              onPress={() => onKey(key)}
              style={({ pressed }) => [styles.key, pressed && styles.pressed]}
            >
              <Text style={styles.label}>{key === "delete" ? "⌫" : key}</Text>
            </Pressable>
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  pad: { gap: space.sm },
  row: { flexDirection: "row", gap: space.sm },
  key: {
    flex: 1,
    minHeight: 52,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.separator,
    backgroundColor: colors.surface,
  },
  pressed: { backgroundColor: colors.accentSoft },
  label: { ...textStyles.title2, color: colors.ink },
});
