// Sign out with changes still waiting (design me-sign-out-unsent-changes): staying is the main
// button, dropping is red text. Words from ../sign-out-warning.ts. A third copy of the centered
// dialog (OverlapDialog, SettleDialog): moving it to @jovi/ui needs its Figma node and a story.
import { Button, colors, radius, space, textStyles } from "@jovi/ui";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { t } from "../../../i18n";
import type { SignOutWarning } from "../sign-out-warning";

export function SignOutDialog({
  warning,
  busy,
  onStay,
  onDrop,
}: {
  warning: SignOutWarning | null;
  busy: boolean;
  onStay: () => void;
  onDrop: () => void;
}) {
  return (
    <Modal visible={warning !== null} transparent animationType="fade" onRequestClose={onStay}>
      <View style={styles.center}>
        <View style={styles.shade} />
        {warning ? (
          <View style={styles.card} accessibilityRole="alert">
            <View style={styles.icon}>
              <Text style={styles.iconText}>{t("me.signOutUnsent.icon")}</Text>
            </View>
            <Text accessibilityRole="header" style={styles.title}>
              {warning.title}
            </Text>
            <Text style={styles.body}>{warning.body}</Text>
            <View style={styles.buttons}>
              <Button variant="accent" label={warning.stay} disabled={busy} onPress={onStay} />
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ disabled: busy }}
                disabled={busy}
                onPress={onDrop}
                style={styles.drop}
              >
                <Text style={styles.dropText}>{warning.drop}</Text>
              </Pressable>
            </View>
          </View>
        ) : null}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: "center", padding: space.xxxl },
  // The Me tab shows dimmed behind (design); no scrim token yet, so ink at 40%.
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
  // 44 pt tap (ui-and-design.md).
  drop: { minHeight: 44, alignItems: "center", justifyContent: "center" },
  dropText: { ...textStyles.headline, color: colors.danger },
});
