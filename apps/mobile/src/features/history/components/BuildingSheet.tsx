// Export to Excel / Building (design 251:9023): a big export is built in the background. The
// sheet names the file and says a notice comes when it is ready; OK closes it (B302).
import { LegacyButton as Button, radius, space, textStyles, themed } from "@jovi/ui";
import { Modal, Pressable, Text, View } from "react-native";
import { buildingSheet } from "../history";

export function BuildingSheet({
  file,
  onClose,
}: {
  /** The queued export; null hides the sheet. */
  file: { month: string; jobs: number } | null;
  onClose: () => void;
}) {
  const styles = useStyles();
  const words = file ? buildingSheet(file.month, file.jobs) : null;
  return (
    <Modal visible={words !== null} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={words?.button}
        style={styles.shade}
        onPress={onClose}
      />
      {words ? (
        <View style={styles.sheet}>
          <View style={styles.grabber} />
          <View style={styles.file} accessible>
            <View style={styles.tile}>
              <Text style={styles.tileText}>{words.tile}</Text>
            </View>
            <View style={styles.fileWords}>
              <Text style={styles.name}>{words.fileName}</Text>
              <Text style={styles.muted}>{words.title}</Text>
            </View>
          </View>
          <Text style={styles.muted}>{words.body}</Text>
          <Button variant="accent" label={words.button} onPress={onClose} />
        </View>
      ) : null}
    </Modal>
  );
}

const useStyles = themed((colors) => ({
  shade: { flex: 1 },
  sheet: {
    gap: space.lg,
    padding: space.xl,
    paddingBottom: space.xxl,
    borderTopStartRadius: radius.xl,
    borderTopEndRadius: radius.xl,
    backgroundColor: colors.legacy.surface,
  },
  grabber: {
    alignSelf: "center",
    width: 36,
    height: 5,
    borderRadius: radius.full,
    backgroundColor: colors.legacy.separator,
  },
  file: { flexDirection: "row", alignItems: "center", gap: space.md },
  tile: {
    width: 44,
    height: 52,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.md,
    backgroundColor: colors.legacy.successSoft,
  },
  tileText: { ...textStyles.caption, color: colors.legacy.success },
  fileWords: { flex: 1, gap: space.xs },
  name: { ...textStyles.headline, color: colors.legacy.ink },
  muted: { ...textStyles.callout, color: colors.legacy.inkMuted },
}));
