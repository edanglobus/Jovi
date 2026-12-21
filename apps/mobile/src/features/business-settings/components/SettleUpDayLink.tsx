// The Me tab's "Settle-up day" row (B195) with the saved day, only for someone the token lets
// manage the business (display only; the API checks). Tapping it opens the sheet.
import { colors, radius, space, textStyles } from "@jovi/ui";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSettleUpRow } from "../hooks/use-settle-up-day";
import type { SettleUpSaveOutcome } from "../settle-up-day";
import { SettleUpDaySheet } from "./SettleUpDaySheet";

export function SettleUpDayLink() {
  const { row, business, hide } = useSettleUpRow();
  const [open, setOpen] = useState(false);
  if (!row || !business) return null;
  const close = (done?: SettleUpSaveOutcome) => {
    setOpen(false);
    if (done?.kind === "gone") hide();
  };
  return (
    <View style={styles.card}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${row.label}, ${row.value}`}
        onPress={() => setOpen(true)}
        style={styles.row}
      >
        <Text style={styles.label}>{row.label}</Text>
        <Text style={styles.value}>{row.value}</Text>
        <Text style={styles.chevron}>›</Text>
      </Pressable>
      {open ? <SettleUpDaySheet business={business} onClose={close} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.separator,
    backgroundColor: colors.surface,
    overflow: "hidden",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    minHeight: 52,
    paddingHorizontal: space.lg,
  },
  label: { ...textStyles.body, color: colors.ink, flex: 1 },
  value: { ...textStyles.body, color: colors.inkMuted },
  chevron: { ...textStyles.body, color: colors.inkFaint },
});
