// The list under the New job address field (B82, design new-job-new-job-phone-first.png): the
// customer's last address and properties first, then suggestions.
import { tokens } from "@jovi/shared";
import { radius, space, themed } from "@jovi/ui";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { t } from "../../../i18n";
import type { AddressRow } from "../address-suggest";

const noteOf = (row: AddressRow): string | null => {
  if (row.kind === "past") return t("newJob.address.lastUsed");
  if (row.kind === "property") return row.label ?? t("newJob.address.property");
  return row.secondaryText;
};

export function AddressSuggestions(props: {
  rows: AddressRow[];
  onPick: (row: AddressRow) => void;
}) {
  const styles = useStyles();
  if (props.rows.length === 0) return null;
  return (
    <View style={styles.list}>
      {props.rows.map((row) => {
        const text = row.kind === "suggestion" ? row.mainText : row.text;
        const note = noteOf(row);
        return (
          <Pressable
            key={row.kind === "suggestion" ? row.placeId : `${row.kind} ${noteOf(row)} ${row.text}`}
            accessibilityRole="button"
            accessibilityLabel={note ? `${text}, ${note}` : text}
            onPress={() => props.onPick(row)}
            style={({ pressed }) => [styles.row, pressed && styles.pressed]}
          >
            <Text style={styles.text}>{text}</Text>
            {note ? <Text style={styles.note}>{note}</Text> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

const useStyles = themed((colors) => ({
  list: {
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border.default,
    backgroundColor: colors.bg.surface,
    overflow: "hidden",
  },
  row: { paddingHorizontal: space.lg, paddingVertical: space.md, gap: space.xs },
  pressed: { backgroundColor: colors.bg.selected },
  text: { ...tokens.text.body, color: colors.text.primary },
  note: { ...tokens.text.bodySmall, color: colors.text.tertiary },
}));
