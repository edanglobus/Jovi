// Settle-up day sheet (design 268:9263): Monday to Sunday with a check on the pick, the summary
// "This week closes / Then every", and Save. Words and rules come from ../settle-up-day.ts; the
// pick and the save from ../hooks/use-settle-up-day.ts.
import type { BusinessDetails } from "@jovi/shared";
import {
  LegacyButton as Button,
  PressArea,
  radius,
  StateCard,
  space,
  textStyles,
  themed,
} from "@jovi/ui";
import { Fragment } from "react";
import { Modal, Pressable, ScrollView, Text, View } from "react-native";
import { t } from "../../../i18n";
import { useSettleUpSave } from "../hooks/use-settle-up-day";
import { type SettleUpSaveOutcome, settleUpSheet } from "../settle-up-day";

export function SettleUpDaySheet({
  business,
  onClose,
}: {
  business: BusinessDetails;
  /** The sheet is done: saved, unchanged or no longer allowed (then the page says so). */
  onClose: (done?: SettleUpSaveOutcome) => void;
}) {
  const styles = useStyles();
  const day = useSettleUpSave(business.id, business.settleUp.weekday);
  const sheet = settleUpSheet({
    saved: business.settleUp,
    picked: day.picked,
    timeZone: business.timeZone,
    now: new Date(),
  });
  const { outcome } = day;
  const close = () => onClose();
  const save = async () => {
    const done = await day.save();
    if (done?.closes) onClose(done);
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={close}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t("businessSettings.settleUp.close")}
        style={styles.shade}
        onPress={close}
      />
      <View style={styles.sheet}>
        <ScrollView contentContainerStyle={styles.content}>
          <Text accessibilityRole="header" style={styles.title}>
            {sheet.title}
          </Text>
          <Text style={styles.muted}>{sheet.body}</Text>
          <View style={styles.list}>
            {sheet.days.map((one, index) => (
              <Fragment key={one.weekday}>
                {index > 0 ? <View style={styles.separator} /> : null}
                <PressArea
                  accessibilityRole="radio"
                  accessibilityState={{ checked: one.checked }}
                  onPress={() => day.pick(one.weekday)}
                  style={styles.row}
                >
                  <View style={styles.rowText}>
                    <Text style={styles.name}>{one.name}</Text>
                    {one.hint ? <Text style={styles.hint}>{one.hint}</Text> : null}
                  </View>
                  {one.checked ? <Text style={styles.check}>✓</Text> : null}
                </PressArea>
              </Fragment>
            ))}
          </View>
          <View style={styles.summary}>
            <View style={styles.summaryRow}>
              <Text style={styles.muted}>{sheet.summary.closesLabel}</Text>
              <Text style={styles.name}>{sheet.summary.closesOn}</Text>
            </View>
            <View style={styles.summaryRow}>
              <Text style={styles.muted}>{sheet.summary.everyLabel}</Text>
              <Text style={styles.name}>{sheet.summary.every}</Text>
            </View>
          </View>
          {outcome && !outcome.closes ? (
            <StateCard
              inline
              tone={outcome.kind === "offline" ? "warning" : "danger"}
              title={outcome.text}
            />
          ) : null}
          <Button
            variant="accent"
            label={sheet.save.label}
            loading={day.saving}
            onPress={() => void save()}
          />
        </ScrollView>
      </View>
    </Modal>
  );
}

const useStyles = themed((colors) => ({
  shade: { flex: 1 },
  sheet: {
    maxHeight: "85%",
    borderTopStartRadius: radius.xl,
    borderTopEndRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.legacy.separator,
    backgroundColor: colors.legacy.surface,
  },
  content: { gap: space.lg, padding: space.xl },
  title: { ...textStyles.title2, color: colors.legacy.ink },
  muted: { ...textStyles.callout, color: colors.legacy.inkMuted },
  list: {
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.legacy.separator,
    overflow: "hidden",
  },
  separator: { height: 1, backgroundColor: colors.legacy.separator },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    minHeight: 52,
    paddingHorizontal: space.lg,
  },
  rowText: { flex: 1, gap: space.xs },
  name: { ...textStyles.body, color: colors.legacy.ink },
  hint: { ...textStyles.footnote, color: colors.legacy.inkMuted },
  check: { ...textStyles.headline, color: colors.legacy.accent },
  summary: {
    gap: space.sm,
    padding: space.lg,
    borderRadius: radius.lg,
    backgroundColor: colors.legacy.soft,
  },
  summaryRow: { flexDirection: "row", justifyContent: "space-between", gap: space.md },
}));
