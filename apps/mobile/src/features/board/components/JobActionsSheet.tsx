// Job actions after a tap on an In progress or Later today job (design owner-companion-today-and-
// dispatch, Job actions / Menu). Only Cancel job for now; what shows comes from ../cancel.ts.
import { colors, radius, space, textStyles } from "@jovi/ui";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { t } from "../../../i18n";
import type { jobActions } from "../cancel";

export function JobActionsSheet({
  sheet,
  onCancelJob,
  onDismiss,
  onClose,
}: {
  sheet: ReturnType<typeof jobActions> | null;
  onCancelJob: () => void;
  /** iOS only: Job actions has gone, so the next sheet may open. */
  onDismiss: () => void;
  onClose: () => void;
}) {
  return (
    <Modal
      visible={sheet !== null}
      transparent
      animationType="slide"
      onRequestClose={onClose}
      onDismiss={onDismiss}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t("board.actions.close")}
        style={styles.shade}
        onPress={onClose}
      />
      {sheet ? (
        <View style={styles.sheet}>
          <View style={styles.grabber} />
          <View style={styles.head}>
            <Text accessibilityRole="header" style={styles.title}>
              {sheet.title}
            </Text>
            <Text style={styles.muted}>{sheet.status}</Text>
          </View>
          {sheet.cancel ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${sheet.cancel.title}. ${sheet.cancel.subtitle}`}
              style={styles.option}
              onPress={onCancelJob}
            >
              <View style={styles.icon}>
                <Text style={styles.iconText}>×</Text>
              </View>
              <View style={styles.optionText}>
                <Text style={styles.danger}>{sheet.cancel.title}</Text>
                <Text style={styles.muted}>{sheet.cancel.subtitle}</Text>
              </View>
            </Pressable>
          ) : null}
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
    alignSelf: "center",
    width: 36,
    height: 5,
    borderRadius: radius.full,
    backgroundColor: colors.separator,
  },
  head: { gap: space.xs },
  title: { ...textStyles.title2, color: colors.ink },
  option: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: space.lg },
  icon: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.full,
    backgroundColor: colors.dangerSoft,
  },
  iconText: { ...textStyles.headline, color: colors.danger },
  optionText: { flex: 1, gap: space.xs },
  danger: { ...textStyles.headline, color: colors.danger },
  muted: { ...textStyles.callout, color: colors.inkMuted },
});
