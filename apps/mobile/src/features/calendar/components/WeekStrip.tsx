// Seven days from today, or from where the arrows went, with each day's count (design/v4/calendar-customers/phone-calendar.png). The box is the day
// shown, blue is today.
import { tokens } from "@jovi/shared";
import { themed } from "@jovi/ui";
import { Pressable, Text, useWindowDimensions, View } from "react-native";
import { t } from "../../../i18n";
import type { StripDay } from "../day-list";

/** Under this a day would be less than 44 wide. */
const SMALL = 340;
/** "Wed" at normal text. */
const LEAST = 40;

export function WeekStrip({
  days,
  onPick,
}: {
  days: readonly StripDay[];
  onPick: (day: string) => void;
}) {
  const styles = useStyles();
  // Large text: the days go on in a second row, so none is cut.
  const { fontScale, width } = useWindowDimensions();
  const room = { minWidth: LEAST * fontScale };
  return (
    <View
      role="group"
      aria-label={t("calendar.weekDays")}
      style={[styles.strip, width < SMALL && styles.wide]}
    >
      {days.map((day) => (
        <Pressable
          key={day.day}
          role="button"
          aria-label={day.label}
          aria-selected={day.isShown}
          onPress={() => onPick(day.day)}
          style={({ pressed }) => [
            styles.day,
            room,
            day.isShown && styles.shown,
            pressed && styles.pressed,
          ]}
        >
          <Text style={styles.weekday}>{day.weekday}</Text>
          <Text style={[styles.date, day.isToday && styles.today]}>{day.date}</Text>
          {/* Its line stays without a count, so every day is as high. */}
          <Text style={styles.count}>{day.count ?? " "}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const useStyles = themed((colors) => ({
  strip: { flexDirection: "row", flexWrap: "wrap" },
  // A little past the cards, so a day is 44 wide on a phone of 320.
  wide: { marginHorizontal: -tokens.space[3] },
  day: {
    flexGrow: 1,
    flexBasis: 0,
    alignItems: "center",
    paddingVertical: tokens.space[1],
    borderWidth: 1,
    borderColor: "transparent",
    borderRadius: tokens.radius.sheet,
  },
  shown: { borderColor: colors.border.strong, backgroundColor: colors.bg.surface },
  pressed: { backgroundColor: colors.bg.selected },
  weekday: { ...tokens.text.caption, color: colors.text.tertiary },
  date: {
    ...tokens.text.title,
    lineHeight: 24,
    fontVariant: ["tabular-nums"],
    color: colors.text.primary,
  },
  today: { color: colors.text.link },
  count: { ...tokens.text.caption, fontVariant: ["tabular-nums"], color: colors.text.quaternary },
}));
