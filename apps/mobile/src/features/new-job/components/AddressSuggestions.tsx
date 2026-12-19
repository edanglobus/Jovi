// The list under the New job address field (B82, design new-job-new-job-phone-first.png): the
// customer's last address first, then suggestions.
import { colors, radius, space, textStyles } from "@jovi/ui";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { t } from "../../../i18n";
import { type AddressRow, suggestionText } from "../address-suggest";

export function AddressSuggestions(props: {
  rows: AddressRow[];
  onPick: (row: AddressRow) => void;
}) {
  if (props.rows.length === 0) return null;
  return (
    <View style={styles.list}>
      {props.rows.map((row) => {
        const text = row.kind === "past" ? row.text : suggestionText(row);
        const note = t(
          row.kind === "past" ? "newJob.address.usedLastJob" : "newJob.address.suggestion",
        );
        return (
          <Pressable
            key={row.kind === "past" ? "past" : row.placeId}
            accessibilityRole="button"
            accessibilityLabel={`${text}, ${note}`}
            onPress={() => props.onPick(row)}
            style={({ pressed }) => [styles.row, pressed && styles.pressed]}
          >
            <Text style={styles.text}>{text}</Text>
            <Text style={styles.note}>{note}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  list: {
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.separator,
    backgroundColor: colors.surface,
    overflow: "hidden",
  },
  row: { paddingHorizontal: space.lg, paddingVertical: space.md, gap: space.xs },
  pressed: { backgroundColor: colors.accentSoft },
  text: { ...textStyles.body, color: colors.ink },
  note: { ...textStyles.footnote, color: colors.inkMuted },
});
