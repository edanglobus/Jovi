// Edit job's Date and Start time fields (design E.1): a box that opens the phone's own picker.
// Its Date carries the business's wall time (features/job-time), never the phone's zone.
import { LegacyButton as Button, colors, radius, space, textStyles } from "@jovi/ui";
import DateTimePicker, { DateTimePickerAndroid } from "@react-native-community/datetimepicker";
import { useState } from "react";
import { Modal, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { t } from "../../../i18n";

export function PickerField(props: {
  label: string;
  text: string;
  mode: "date" | "time";
  /** The shown time as a picker Date. */
  value: Date;
  error: string | null;
  onPick: (picked: Date) => void;
}) {
  const { label, text, mode, value, error, onPick } = props;
  const [iosValue, setIosValue] = useState<Date | null>(null);

  const open = () => {
    if (Platform.OS === "ios") {
      setIosValue(value);
      return;
    }
    DateTimePickerAndroid.open({ value, mode, onValueChange: (_event, picked) => onPick(picked) });
  };

  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>{label}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}, ${text}`}
        onPress={open}
        style={[styles.box, error ? styles.boxError : null]}
      >
        <Text style={styles.value}>{text}</Text>
      </Pressable>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {iosValue ? (
        <Modal
          animationType="slide"
          presentationStyle="pageSheet"
          onRequestClose={() => setIosValue(null)}
        >
          <View style={styles.sheet}>
            <DateTimePicker
              value={iosValue}
              mode={mode}
              display={mode === "date" ? "inline" : "spinner"}
              minuteInterval={15}
              onValueChange={(_event, picked) => setIosValue(picked)}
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
                  onPick(iosValue);
                  setIosValue(null);
                }}
              />
            </View>
          </View>
        </Modal>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.sm },
  label: { ...textStyles.subhead, color: colors.inkMuted },
  box: {
    minHeight: 54,
    justifyContent: "center",
    paddingHorizontal: space.lg,
    borderWidth: 1,
    borderColor: colors.separator,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
  },
  boxError: { borderColor: colors.danger },
  value: { ...textStyles.body, color: colors.ink },
  error: { ...textStyles.footnote, color: colors.danger },
  sheet: { flex: 1, gap: space.lg, padding: space.xl, backgroundColor: colors.surface },
  actions: { flexDirection: "row", justifyContent: "flex-end", gap: space.md },
});
