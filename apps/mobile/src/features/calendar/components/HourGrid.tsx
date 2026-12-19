// The hour rail and lines behind the Day and Week views, with the red "now" line. Scrolls up and
// down; 8a shows first.
import { colors, space, textStyles } from "@jovi/ui";
import type { ReactNode } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { hourLabel } from "../calendar";
import { FIRST_HOUR, HOUR_HEIGHT, VISIBLE_HOURS } from "./looks";

const RAIL = 40;
const hours = Array.from({ length: 24 }, (_, hour) => hour);

export function HourGrid({
  nowMinute,
  children,
}: {
  nowMinute: number | null;
  children: ReactNode;
}) {
  return (
    <ScrollView
      nestedScrollEnabled
      style={{ height: HOUR_HEIGHT * VISIBLE_HOURS }}
      contentOffset={{ x: 0, y: HOUR_HEIGHT * FIRST_HOUR }}
    >
      <View style={{ height: HOUR_HEIGHT * 24, flexDirection: "row" }}>
        <View style={{ width: RAIL }}>
          {hours.map((hour) => (
            <Text key={hour} style={[styles.hour, { top: hour * HOUR_HEIGHT }]}>
              {hourLabel(hour)}
            </Text>
          ))}
        </View>
        <View style={styles.body}>
          {hours.map((hour) => (
            <View key={hour} style={[styles.line, { top: hour * HOUR_HEIGHT }]} />
          ))}
          {children}
          {nowMinute === null ? null : (
            <View style={[styles.now, { top: (nowMinute / 60) * HOUR_HEIGHT }]} />
          )}
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  hour: { position: "absolute", start: 0, ...textStyles.caption, color: colors.inkMuted },
  body: { flex: 1 },
  line: {
    position: "absolute",
    start: 0,
    end: 0,
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.separator,
  },
  now: {
    position: "absolute",
    start: -space.xs,
    end: 0,
    height: 2,
    backgroundColor: colors.danger,
  },
});
