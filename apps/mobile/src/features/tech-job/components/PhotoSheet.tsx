// Add a photo (B67, design 251:8834): Take a photo, Choose from photos and, once a photo was
// added, Remove photo. The picker opens only after the sheet has gone (iOS shows one at a time).
import { tokens } from "@jovi/shared";
import { Button, GroupCard, ListRow, TextLink, themed } from "@jovi/ui";
import { useState } from "react";
import { Modal, Platform, Pressable, Text, View } from "react-native";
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
  const styles = useStyles();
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
        <View style={styles.words}>
          <Text role="heading" style={styles.title}>
            {t("close.photo.sheetTitle")}
          </Text>
          <Text style={styles.line}>{t("close.photo.sheetBody")}</Text>
        </View>
        <GroupCard>
          {rows
            .filter((row) => row !== "remove")
            .map((row) => (
              <ListRow key={row} title={rowText(row)} onPress={() => choose(row)} />
            ))}
        </GroupCard>
        {rows.includes("remove") ? (
          <TextLink tone="danger" style={styles.remove} onPress={() => choose("remove")}>
            {rowText("remove")}
          </TextLink>
        ) : null}
        <Button variant="tertiary" onPress={onClose}>
          {t("close.photo.cancel")}
        </Button>
      </View>
    </Modal>
  );
}

const useStyles = themed((colors) => ({
  shade: { flex: 1 },
  sheet: {
    gap: tokens.space[4],
    padding: tokens.space[4],
    paddingBottom: tokens.space[6],
    borderTopStartRadius: tokens.radius.phoneCard,
    borderTopEndRadius: tokens.radius.phoneCard,
    backgroundColor: colors.bg.surface,
  },
  grabber: {
    alignSelf: "center",
    width: 36,
    height: 5,
    borderRadius: tokens.radius.full,
    backgroundColor: colors.border.strong,
  },
  words: { gap: tokens.space[1] },
  title: { ...tokens.text.heading2, color: colors.text.primary },
  line: { ...tokens.text.bodySmall, color: colors.text.tertiary },
  remove: { alignSelf: "center" },
}));
