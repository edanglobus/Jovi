// The seven days in the new look (design/v4/servlex-look/6-jobs.webp): the shown one is a white card, today is blue,
// and a dot says that there are jobs. Its words are read aloud.
import { tokens } from "@jovi/shared";
import { themed, useColors } from "@jovi/ui";
import { Pressable, Text, useWindowDimensions, View } from "react-native";
import { t } from "../../../i18n";
import type { DotDay } from "../day-grid";

/** "Wed" at normal text. */
const LEAST = 40;
const DOT = 6;

export function DayDots({
  days,
  onPick,
}: {
  days: readonly DotDay[];
  onPick: (day: string) => void;
}) {
  const styles = useStyles();
  const { step } = useColors();
  // Large text: the days go on in a second row, so none is cut.
  const { fontScale } = useWindowDimensions();
  const room = { minWidth: LEAST * fontScale };
  return (
    <View role="group" aria-label={t("calendar.weekDays")} style={styles.strip}>
      {days.map(({ day, label, isShown, isToday, weekday, date, dot }) => (
        <Pressable
          key={day}
          role="button"
          aria-label={label}
          aria-selected={isShown}
          onPress={() => onPick(day)}
          style={({ pressed }) => [
            styles.day,
            room,
            isShown && styles.shown,
            pressed && !isShown && styles.pressed,
          ]}
        >
          <Text style={styles.weekday}>{weekday}</Text>
          <Text style={[styles.date, isToday && styles.today]}>{date}</Text>
          <View style={[styles.dot, dot && { backgroundColor: step[dot] }]} />
        </Pressable>
      ))}
    </View>
  );
}

const useStyles = themed((colors) => ({
  strip: { flexDirection: "row", flexWrap: "wrap" },
  day: {
    flexGrow: 1,
    flexBasis: 0,
    alignItems: "center",
    paddingTop: tokens.space[2],
    paddingBottom: 6,
    borderRadius: tokens.radius.sheet,
  },
  shown: { backgroundColor: colors.bg.card },
  pressed: { backgroundColor: colors.bg.selected },
  weekday: { ...tokens.text.caption, lineHeight: 18, color: colors.text.tertiary },
  date: {
    ...tokens.text.title,
    lineHeight: 24,
    fontVariant: ["tabular-nums"],
    color: colors.text.primary,
  },
  today: { color: colors.text.link },
  dot: { width: DOT, height: DOT, borderRadius: DOT / 2, marginTop: 5 },
}));
