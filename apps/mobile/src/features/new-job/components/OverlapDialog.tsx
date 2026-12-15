// The tech is busy then (design owner-companion-calendar, New calendar slot / Overlap warning).
// Words from ../assign.ts. Stays in this feature until a second screen needs a dialog (reuse.md).
import { Button, colors, radius, space, textStyles } from "@jovi/ui";
import { Modal, StyleSheet, Text, View } from "react-native";
import { t } from "../../../i18n";

export function OverlapDialog({
  words,
  sending,
  onPickAnother,
  onAnyway,
}: {
  words: { title: string; body: string; pickAnother: string; anyway: string } | null;
  sending: boolean;
  onPickAnother: () => void;
  onAnyway: () => void;
}) {
  return (
    <Modal visible={words !== null} transparent animationType="fade" onRequestClose={onPickAnother}>
      <View style={styles.center}>
        <View style={styles.shade} />
        {words ? (
          <View style={styles.card} accessibilityRole="alert">
            <View style={styles.icon}>
              <Text style={styles.iconText}>{t("newJob.overlap.icon")}</Text>
            </View>
            <Text accessibilityRole="header" style={styles.title}>
              {words.title}
            </Text>
            <Text style={styles.body}>{words.body}</Text>
            <View style={styles.buttons}>
              <Button variant="accent" label={words.pickAnother} onPress={onPickAnother} />
              <Button variant="ghost" label={words.anyway} loading={sending} onPress={onAnyway} />
            </View>
          </View>
        ) : null}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: "center", padding: space.xxxl },
  // The calendar shows dimmed behind (design); no scrim token yet, so ink at 40%.
  shade: { ...StyleSheet.absoluteFill, backgroundColor: colors.ink, opacity: 0.4 },
  card: {
    alignItems: "center",
    gap: space.md,
    padding: space.xl,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
  },
  icon: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.full,
    backgroundColor: colors.warningSoft,
  },
  iconText: { ...textStyles.headline, color: colors.warning },
  title: { ...textStyles.title2, color: colors.ink, textAlign: "center" },
  body: { ...textStyles.callout, color: colors.inkMuted, textAlign: "center" },
  buttons: { alignSelf: "stretch", gap: space.sm },
});
