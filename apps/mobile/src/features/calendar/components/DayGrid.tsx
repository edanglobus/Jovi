// Day by technician: Unassigned, then a column per tech; blocks by business-time start and
// length. Many techs scroll sideways; long names are cut with "…".
import type { Calendar } from "@jovi/shared";
import { colors, space, textStyles } from "@jovi/ui";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { dayColumns, placeBlock } from "../calendar";
import { Block } from "./Block";
import { HourGrid } from "./HourGrid";
import { HOUR_HEIGHT } from "./looks";

const COLUMN = 110;

export function DayGrid({ calendar, nowMinute }: { calendar: Calendar; nowMinute: number | null }) {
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
});
