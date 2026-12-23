// Day by technician: Needs a tech, then a column per tech; blocks by business-time start and
// length. Many techs scroll sideways; long names are cut with "…".
import type { Calendar } from "@jovi/shared";
import { colors, space, textStyles } from "@jovi/ui";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { t } from "../../../i18n";
import { dayColumns, placeBlock } from "../calendar";
import { Block } from "./Block";
import { HourGrid } from "./HourGrid";
import { HOUR_HEIGHT } from "./looks";

const COLUMN = 110;

export function DayGrid({
  calendar,
  nowMinute,
  onTapSlot,
}: {
  calendar: Calendar;
  nowMinute: number | null;
  /** A tap on the grid: the column (null = Needs a tech) and minutes since the day's midnight. */
  onTapSlot?: (techId: string | null, minute: number) => void;
}) {
  const columns = dayColumns(calendar);
  return (
    <ScrollView horizontal nestedScrollEnabled>
      <View style={{ width: 40 + COLUMN * columns.length }}>
        <View style={styles.heads}>
          {columns.map((column) => (
            <Text
              key={column.techId ?? "unassigned"}
              numberOfLines={1}
              style={[styles.head, column.techId === null && styles.unassigned]}
            >
              {column.name}
            </Text>
          ))}
        </View>
        <HourGrid nowMinute={nowMinute}>
          {onTapSlot
            ? columns.map((column, index) => (
                // Under the blocks: a tap on a block never lands here (../slot.ts checks too).
                <Pressable
                  key={`tap.${column.techId ?? "unassigned"}`}
                  accessibilityRole="button"
                  accessibilityLabel={t("calendar.slot.open", { column: column.name })}
                  style={[styles.tap, { start: index * COLUMN, width: COLUMN }]}
                  onPress={(event) =>
                    onTapSlot(column.techId, (event.nativeEvent.locationY / HOUR_HEIGHT) * 60)
                  }
                />
              ))
            : null}
          {columns.map((column, index) =>
            column.jobs.map((job) => {
              const { startMinute, minutes } = placeBlock(job, calendar.from, calendar.timeZone);
              return (
                <Block
                  key={job.id}
                  job={job}
                  style={{
                    top: (startMinute / 60) * HOUR_HEIGHT,
                    height: Math.max(24, (minutes / 60) * HOUR_HEIGHT - 2),
                    start: index * COLUMN + 2,
                    width: COLUMN - 4,
                  }}
                />
              );
            }),
          )}
        </HourGrid>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  heads: { flexDirection: "row", paddingStart: 40, paddingBottom: space.sm },
  head: {
    width: COLUMN,
    paddingHorizontal: space.xs,
    ...textStyles.subhead,
    color: colors.inkMuted,
  },
  unassigned: { color: colors.warning },
  tap: { position: "absolute", top: 0, bottom: 0 },
});
