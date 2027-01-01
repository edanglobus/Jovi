// Phone DayDots (design/v4/servlex-look/6-jobs.webp): seven days of Calendar and My schedule. The shown one is a white
// card, today is blue, and a dot says that there are jobs. Its words are read aloud.
import type { StepColor } from "@jovi/shared";
import { Text, useWindowDimensions, View } from "react-native";
import { useColors } from "../look";
import { DimmingPressable } from "./PressArea";

export type DotDay = {
  day: string;
  /** Read aloud: "Monday, December 28, today, 4 jobs". */
  label: string;
  /** "Mon" over "28". */
  weekday: string;
  date: string;
  isShown: boolean;
  isToday: boolean;
  dot: StepColor | null;
};

export type DayDotsProps = {
  /** What the days do, for screen readers. */
  label: string;
  days: readonly DotDay[];
  onPick: (day: string) => void;
};

/** "Wed" at normal text. */
const LEAST = 40;

export function DayDots({ label, days, onPick }: DayDotsProps) {
  const { step } = useColors();
  // Large text: the days go on in a second row, so none is cut.
  const { fontScale } = useWindowDimensions();
  return (
    <View role="group" aria-label={label} className="flex-row flex-wrap">
      {days.map(({ day, label: words, isShown, isToday, weekday, date, dot }) => (
        <DimmingPressable
          key={day}
          role="button"
          aria-label={words}
          aria-selected={isShown}
          onPress={() => onPick(day)}
          className={`grow basis-0 items-center rounded-sheet pt-2 pb-1.5 ${isShown ? "bg-bg-card" : ""}`}
          style={{ minWidth: LEAST * fontScale }}
        >
          <Text className="font-sans text-caption leading-[18px] text-text-tertiary">
            {weekday}
          </Text>
          <Text
            className={`font-sans text-title leading-[24px] tabular-nums ${isToday ? "text-text-link" : "text-text-primary"}`}
          >
            {date}
          </Text>
          <View
            className="mt-1.25 size-1.5 rounded-full"
            style={dot ? { backgroundColor: step[dot] } : undefined}
          />
        </DimmingPressable>
      ))}
    </View>
  );
}
