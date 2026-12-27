// Job actions after a tap on a job on the board (design owner-companion-today-and-dispatch, Job
// actions / Menu): Open the job and Cancel job, then the other open jobs behind the same row. What
// shows comes from ../job-actions.ts and ../open-jobs.ts.
import { Icon, PressArea, radius, space, textStyles, themed, useColors } from "@jovi/ui";
import { Modal, Pressable, ScrollView, Text, View } from "react-native";
import { t } from "../../../i18n";
import type { jobActions } from "../job-actions";

export function JobActionsSheet({
  sheet,
  others,
  onOther,
  onOpenJob,
  onCancelJob,
  onDismiss,
  onClose,
}: {
  sheet: ReturnType<typeof jobActions> | null;
  others: readonly { id: string; title: string }[];
  /** The sheet turns to that job. */
  onOther: (id: string) => void;
  onOpenJob: () => void;
  onCancelJob: () => void;
  /** iOS only: Job actions has gone, so the next sheet may open. */
  onDismiss: () => void;
  onClose: () => void;
}) {
  const colors = useColors();
  const styles = useStyles();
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
          {sheet.open ? (
            <PressArea accessibilityRole="button" style={styles.option} onPress={onOpenJob}>
              <View style={[styles.icon, styles.openIcon]} aria-hidden>
                <Icon name="briefcase" color={colors.legacy.ink} />
              </View>
              <Text style={[styles.optionText, styles.open]}>{sheet.open.title}</Text>
            </PressArea>
          ) : null}
          {sheet.cancel ? (
            <PressArea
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
            </PressArea>
          ) : null}
          {others.length > 0 ? (
            <ScrollView style={styles.others}>
              <Text accessibilityRole="header" style={styles.muted}>
                {t("board.actions.others")}
              </Text>
              {others.map(({ id, title }) => (
                <PressArea
                  key={id}
                  accessibilityRole="button"
                  style={styles.option}
                  onPress={() => onOther(id)}
                >
                  <Text style={[styles.optionText, styles.open]}>{title}</Text>
                  <Icon name="chevron-forward" color={colors.legacy.inkMuted} />
                </PressArea>
              ))}
            </ScrollView>
          ) : null}
        </View>
      ) : null}
    </Modal>
  );
}

const useStyles = themed((colors) => ({
  shade: { flex: 1 },
  sheet: {
    maxHeight: "85%",
    gap: space.lg,
    padding: space.xl,
    paddingBottom: space.xxl,
    borderTopStartRadius: radius.lg,
    borderTopEndRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.legacy.separator,
    backgroundColor: colors.legacy.surface,
  },
  grabber: {
    alignSelf: "center",
    width: 36,
    height: 5,
    borderRadius: radius.full,
    backgroundColor: colors.legacy.separator,
  },
  others: { flexGrow: 0, flexShrink: 1 },
  head: { gap: space.xs },
  title: { ...textStyles.title2, color: colors.legacy.ink },
  option: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: space.lg },
  icon: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.full,
    backgroundColor: colors.legacy.dangerSoft,
  },
  openIcon: { backgroundColor: colors.legacy.soft },
  open: { ...textStyles.headline, color: colors.legacy.ink },
  iconText: { ...textStyles.headline, color: colors.legacy.danger },
  optionText: { flex: 1, gap: space.xs },
  danger: { ...textStyles.headline, color: colors.legacy.danger },
  muted: { ...textStyles.callout, color: colors.legacy.inkMuted },
}));
