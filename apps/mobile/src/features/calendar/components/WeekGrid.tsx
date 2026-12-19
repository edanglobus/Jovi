// Week: Monday to Sunday at a glance; blocks have no text and sit side by side when they
// overlap. Tapping a day opens its Day view.
import type { Calendar } from "@jovi/shared";
import { colors, radius, space, textStyles } from "@jovi/ui";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { dayOfMonth, lanes, placeBlock, weekDays, weekdayLetter } from "../calendar";
import { Block } from "./Block";
import { HourGrid } from "./HourGrid";
import { HOUR_HEIGHT } from "./looks";

export function WeekGrid({
  calendar,
  today,
  nowMinute,
  onOpenDay,
}: {
  calendar: Calendar;
  today: string;
  nowMinute: number | null;
  onOpenDay: (day: string) => void;
}) {
  const days = weekDays(calendar);
  const share = 100 / days.length;
  return (
    <View>
      <View style={styles.heads}>
        {days.map(({ day }) => (
          <Pressable
            key={day}
            accessibilityRole="button"
            onPress={() => onOpenDay(day)}
            style={styles.head}
          >
            <Text style={styles.letter}>{weekdayLetter(day)}</Text>
            <View style={[styles.date, day === today && styles.dateToday]}>
              <Text style={[styles.dateText, day === today && styles.dateTextToday]}>
                {dayOfMonth(day)}
              </Text>
            </View>
          </Pressable>
        ))}
      </View>
      <HourGrid nowMinute={null}>
        {days.map(({ day, jobs }, index) => {
          const placed = lanes(jobs, day, calendar.timeZone);
          return (
            <Pressable
              key={day}
              accessibilityRole="button"
              onPress={() => onOpenDay(day)}
              style={[
                styles.column,
                { start: `${index * share}%` as const, width: `${share}%` as const },
              ]}
            >
              {jobs.map((job) => {
                const { startMinute, minutes } = placeBlock(job, day, calendar.timeZone);
                const lane = placed.get(job.id) ?? { lane: 0, of: 1 };
                return (
                  <Block
                    key={job.id}
                    job={job}
                    showText={false}
                    style={{
                      top: (startMinute / 60) * HOUR_HEIGHT,
                      height: Math.max(12, (minutes / 60) * HOUR_HEIGHT - 2),
                      start: `${(lane.lane * 100) / lane.of}%` as const,
                      width: `${100 / lane.of}%` as const,
                    }}
                  />
                );
              })}
              {day === today && nowMinute !== null ? (
                <View style={[styles.now, { top: (nowMinute / 60) * HOUR_HEIGHT }]} />
              ) : null}
            </Pressable>
          );
        })}
      </HourGrid>
    </View>
  );
}

const styles = StyleSheet.create({
  heads: { flexDirection: "row", paddingStart: 40, paddingBottom: space.sm },
  head: { flex: 1, alignItems: "center", gap: space.xs, minHeight: 44 },
  letter: { ...textStyles.caption, color: colors.inkMuted },
  date: {
    width: 32,
    height: 32,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  dateToday: { backgroundColor: colors.ink },
  dateText: { ...textStyles.callout, color: colors.ink },
  dateTextToday: { color: colors.surface },
  column: { position: "absolute", top: 0, bottom: 0, paddingHorizontal: 2 },
  now: { position: "absolute", start: 0, end: 0, height: 2, backgroundColor: colors.danger },
});
