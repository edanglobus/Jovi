// Add a photo (B67, design 251:8834): Take a photo, Choose from photos and, once a photo was
// added, Remove photo. The picker opens only after the sheet has gone (iOS shows one at a time).
import { LegacyButton as Button, colors, radius, space, textStyles } from "@jovi/ui";
import { useState } from "react";
import { Modal, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { t } from "../../../i18n";
import type { SheetRow } from "../close-photo";

const rowText = (row: SheetRow) =>
  t(
    row === "take"
      ? "close.photo.take"
      : row === "choose"
        ? "close.photo.choose"
        : "close.photo.remove",
  );

export function PhotoSheet({
  rows,
  open,
  onClose,
  onPick,
}: {
  rows: SheetRow[];
  open: boolean;
  onClose: () => void;
  /** Called once the sheet has gone. */
  onPick: (row: SheetRow) => void;
}) {
  const [picked, setPicked] = useState<SheetRow | null>(null);
  const choose = (row: SheetRow) => {
    onClose();
    // Modal onDismiss runs on iOS only.
    if (Platform.OS === "ios") setPicked(row);
    else onPick(row);
  };
  return (
    <Modal
      visible={open}
      transparent
      animationType="slide"
      onRequestClose={onClose}
      onDismiss={() => {
        if (picked) onPick(picked);
        setPicked(null);
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t("close.photo.cancel")}
        style={styles.shade}
        onPress={onClose}
      />
      <View style={styles.sheet}>
        <View style={styles.grabber} />
        <Text accessibilityRole="header" style={styles.title}>
          {t("close.photo.sheetTitle")}
        </Text>
        <Text style={styles.muted}>{t("close.photo.sheetBody")}</Text>
        <View style={styles.list}>
          {rows.map((row, index) => (
            <Pressable
              key={row}
              accessibilityRole="button"
              style={[styles.row, index > 0 && styles.rowLine]}
              onPress={() => choose(row)}
            >
              <Text style={row === "remove" ? styles.danger : styles.rowText}>{rowText(row)}</Text>
            </Pressable>
          ))}
        </View>
        <Button variant="ghost" label={t("close.photo.cancel")} onPress={onClose} />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  shade: { flex: 1 },
  sheet: {
    gap: space.lg,
    padding: space.xl,
    paddingBottom: space.xxl,
    borderTopStartRadius: radius.xl,
    borderTopEndRadius: radius.xl,
    backgroundColor: colors.surface,
  },
  grabber: {
    alignSelf: "center",
    width: 36,
    height: 5,
    borderRadius: radius.full,
    backgroundColor: colors.separator,
  },
  title: { ...textStyles.title1, color: colors.ink },
  muted: { ...textStyles.callout, color: colors.inkMuted },
  list: { borderRadius: radius.lg, backgroundColor: colors.background, overflow: "hidden" },
  row: { padding: space.lg },
  rowLine: { borderTopWidth: 1, borderTopColor: colors.separator },
  rowText: { ...textStyles.body, color: colors.ink },
  danger: { ...textStyles.body, color: colors.danger },
});
