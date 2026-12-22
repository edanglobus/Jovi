// The When segment (design: owner-companion-new-job, Full form): "Now | Pick date & time". The
// picker is the phone's own; its Date carries the business's wall time (../when.ts). Stays in this
// feature until a second screen needs a segment (then @jovi/ui).

import { LegacyButton as Button, colors, radius, space, textStyles } from "@jovi/ui";
import DateTimePicker, { DateTimePickerAndroid } from "@react-native-community/datetimepicker";
import { useState } from "react";
import { Modal, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { t } from "../../../i18n";
import {
  canOpenPicker,
  deviceTimeZone,
  pickerDate,
  pickerMinimum,
  pickerStart,
  whenRowText,
} from "../when";

export interface WhenFieldProps {
  when: "now" | "scheduled";
  scheduledAt: string | null;
  /** Undefined while the business zone loads or after it failed. */
  businessTimeZone: string | undefined;
  /** The zone failed to load: the retry note offers to ask again. */
  zoneFailed: boolean;
  error: string | undefined;
  onNow: () => void;
  onPick: (picked: Date) => void;
  onRetry: () => void;
}

export function WhenField(props: WhenFieldProps) {
  const { when, scheduledAt, businessTimeZone, error } = props;
  const [iosValue, setIosValue] = useState<Date | null>(null);
  const [blocked, setBlocked] = useState(false);

  const open = () => {
    if (!canOpenPicker(businessTimeZone)) {
      setBlocked(true);
      return;
    }
    setBlocked(false);
    const now = new Date();
    const start = pickerDate(pickerStart(now, businessTimeZone, scheduledAt));
    const minimumDate = pickerMinimum(now, businessTimeZone);
    if (Platform.OS === "ios") {
      setIosValue(start);
      return;
    }
    // Android has no date-and-time dialog: the date first, then the time on that date.
    DateTimePickerAndroid.open({
      value: start,
      mode: "date",
      minimumDate,
      onValueChange: (_event, day) =>
        DateTimePickerAndroid.open({
          value: day,
          mode: "time",
          onValueChange: (_timeEvent, time) => props.onPick(time),
        }),
    });
  };

  return (
    <View style={styles.wrap}>
      <View
        style={styles.segment}
        accessibilityRole="radiogroup"
        accessibilityLabel={t("newJob.when")}
      >
        <Choice label={t("newJob.now")} on={when === "now"} onPress={props.onNow} />
        <Choice label={t("newJob.pickTime")} on={when === "scheduled"} onPress={open} />
      </View>
      {when === "scheduled" && scheduledAt ? (
        <Pressable accessibilityRole="button" onPress={open} style={styles.row}>
          <Text style={styles.rowText}>
            {whenRowText(scheduledAt, { businessTimeZone, deviceTimeZone: deviceTimeZone() })}
          </Text>
          <Text style={styles.change}>{t("newJob.changeTime")}</Text>
        </Pressable>
      ) : null}
      {!businessTimeZone && (blocked || (when === "scheduled" && scheduledAt)) ? (
        <View style={styles.note}>
          <Text style={styles.muted}>
            {props.zoneFailed ? t("newJob.zoneFailed") : t("newJob.zoneLoading")}
          </Text>
          {props.zoneFailed ? (
            <Button
              variant="tinted"
              size="small"
              label={t("newJob.retry")}
              onPress={props.onRetry}
            />
          ) : null}
        </View>
      ) : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {iosValue && businessTimeZone ? (
        <Modal
          animationType="slide"
          presentationStyle="pageSheet"
          onRequestClose={() => setIosValue(null)}
        >
          <View style={styles.backdrop}>
            <View style={styles.sheet}>
              <DateTimePicker
                value={iosValue}
                mode="datetime"
                display="inline"
                minuteInterval={15}
                minimumDate={pickerMinimum(new Date(), businessTimeZone)}
                onValueChange={(_event, value) => setIosValue(value)}
              />
              <View style={styles.actions}>
                <Button
                  variant="tinted"
                  label={t("newJob.cancel")}
                  onPress={() => setIosValue(null)}
                />
                <Button
                  variant="accent"
                  label={t("newJob.done")}
                  onPress={() => {
                    props.onPick(iosValue);
                    setIosValue(null);
                  }}
                />
              </View>
            </View>
          </View>
        </Modal>
      ) : null}
    </View>
  );
}

function Choice({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: on }}
      onPress={onPress}
      style={[styles.choice, on && styles.choiceOn]}
    >
      <Text style={[styles.choiceText, !on && styles.choiceTextOff]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.sm },
  segment: {
    flexDirection: "row",
    padding: space.xs,
    borderRadius: radius.md,
    backgroundColor: colors.soft,
  },
  choice: {
    flex: 1,
    minHeight: 44,
    justifyContent: "center",
    alignItems: "center",
    borderRadius: radius.sm,
  },
  choiceOn: { backgroundColor: colors.surface },
  choiceText: { ...textStyles.callout, color: colors.ink },
  choiceTextOff: { color: colors.inkMuted },
  row: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: space.lg,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
  },
  rowText: { ...textStyles.callout, color: colors.ink },
  change: { ...textStyles.callout, color: colors.accent },
  note: { gap: space.sm, alignItems: "flex-start" },
  muted: { ...textStyles.footnote, color: colors.inkMuted },
  error: { ...textStyles.footnote, color: colors.danger },
  backdrop: { flex: 1, backgroundColor: colors.surface },
  sheet: { gap: space.lg, padding: space.xl },
  actions: { flexDirection: "row", justifyContent: "flex-end", gap: space.md },
});
