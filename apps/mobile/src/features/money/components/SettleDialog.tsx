// Confirm settlement (design owner-companion-balances, Confirm settlement / Dialog): says what
// will happen, Cancel is always there. Words from ../settle.ts.
import { Button, colors, radius, space, textStyles } from "@jovi/ui";
import { Modal, StyleSheet, Text, View } from "react-native";
import { t } from "../../../i18n";
import type { SettleDialog as Words } from "../settle";

export function SettleDialog({
  words,
  failed,
  sending,
  onConfirm,
  onCancel,
}: {
  words: Words | null;
  /** "Couldn't complete settlement": Confirm becomes Try again with the same key. */
  failed: string | null;
  sending: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Modal visible={words !== null} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.center}>
        <View style={styles.shade} />
        {words ? (
          <View style={styles.card} accessibilityRole="alert">
            <View style={styles.icon}>
              <Text style={styles.iconText}>{t("money.settle.icon")}</Text>
            </View>
            <Text accessibilityRole="header" style={styles.title}>
              {words.title}
            </Text>
            <Text style={styles.body}>{words.body}</Text>
            {failed ? <Text style={styles.failed}>{failed}</Text> : null}
            <View style={styles.buttons}>
              <Button
                variant="accent"
                label={failed ? t("money.retry") : words.confirm}
                loading={sending}
                onPress={onConfirm}
              />
              <Button variant="ghost" label={words.cancel} onPress={onCancel} />
            </View>
          </View>
        ) : null}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: "center", padding: space.xxxl },
  // The screen shows dimmed behind (design); no scrim token yet, so ink at 40% (as OverlapDialog).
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
  failed: { ...textStyles.callout, color: colors.danger, textAlign: "center" },
  buttons: { alignSelf: "stretch", gap: space.sm },
});
