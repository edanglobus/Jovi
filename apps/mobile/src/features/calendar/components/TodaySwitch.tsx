// Today's List / Calendar switch (design Calendar, top right). Only for someone who sees every job.
import { colors, radius, space, textStyles } from "@jovi/ui";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { t } from "../../../i18n";
import type { TodayView } from "../calendar";

export function TodaySwitch({
  view,
  onChange,
}: {
  view: TodayView;
  onChange: (view: TodayView) => void;
}) {
  return (
    <View style={styles.track} accessibilityRole="tablist">
      {(["list", "calendar"] as const).map((option) => {
        const on = option === view;
        return (
          <Pressable
            key={option}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(option)}
            style={[styles.option, on && styles.optionOn]}
          >
            <Text style={[styles.label, on && styles.labelOn]}>{t(`calendar.${option}`)}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: "row",
    alignSelf: "flex-start",
    padding: space.xs,
    borderRadius: radius.md,
    backgroundColor: colors.soft,
  },
  option: {
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: space.lg,
    borderRadius: radius.sm,
  },
  optionOn: { backgroundColor: colors.surface },
  label: { ...textStyles.callout, color: colors.inkMuted },
  labelOn: { color: colors.ink },
});
