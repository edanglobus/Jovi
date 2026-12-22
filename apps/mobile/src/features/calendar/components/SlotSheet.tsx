// The sheet after a tap on an empty slot (design owner-companion-calendar, New calendar slot /
// Empty slot). Words from ../slot.ts. Stays in this feature until a second screen needs a sheet
// (then @jovi/ui, reuse.md).
import { LegacyButton as Button, colors, radius, space, textStyles } from "@jovi/ui";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { t } from "../../../i18n";
import { type Slot, slotSheet } from "../slot";

export function SlotSheet({
  slot,
  now,
  timeZone,
  onReview,
  onClose,
}: {
  slot: Slot | null;
  now: Date;
  timeZone: string;
  onReview: (slot: Slot) => void;
  onClose: () => void;
}) {
  const sheet = slot ? slotSheet(slot, { now, timeZone }) : null;
  return (
    <Modal visible={slot !== null} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t("calendar.slot.close")}
        style={styles.shade}
        onPress={onClose}
      />
      {slot && sheet ? (
        <View style={styles.sheet}>
          <View style={styles.grabber} />
          <Text accessibilityRole="header" style={styles.title}>
            {sheet.title}
          </Text>
          <Text style={styles.body}>
            {slot.techName ? t("calendar.slot.bodyWithTech") : t("calendar.slot.body")}
          </Text>
          <View style={styles.chips}>
            {sheet.chips.map((chip) => (
              <Text key={chip} style={styles.chip}>
                {chip}
              </Text>
            ))}
          </View>
          <Button variant="accent" label={sheet.button} onPress={() => onReview(slot)} />
        </View>
      ) : null}
    </Modal>
  );
}

const styles = StyleSheet.create({
  shade: { flex: 1 },
  sheet: {
    gap: space.lg,
    padding: space.xl,
    paddingBottom: space.xxl,
    borderTopStartRadius: radius.lg,
    borderTopEndRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.separator,
    backgroundColor: colors.surface,
  },
  grabber: {
    width: 36,
    height: 5,
    borderRadius: radius.full,
    backgroundColor: colors.separator,
  },
  title: { ...textStyles.title2, color: colors.ink },
  body: { ...textStyles.callout, color: colors.inkMuted },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  chip: {
    ...textStyles.callout,
    color: colors.accent,
    paddingHorizontal: space.lg,
    paddingVertical: space.sm,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.accent,
    backgroundColor: colors.accentSoft,
    overflow: "hidden",
  },
});
