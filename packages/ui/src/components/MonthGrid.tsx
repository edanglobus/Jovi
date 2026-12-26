// Phone MonthGrid (design/v4/insights/phone-my-month.png): a month as a calendar, darker for more. On a
// narrow screen or with large text it is a list of the days with an amount.
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { useWide } from "../use-wide";

export type MonthGridDay = {
  /** 1 to 31. */
  day: number;
  /** Short, as "$118" or "$1.1K"; null: nothing to show that day. */
  amount: string | null;
  /** The day in words, as "Tuesday, December 1: $118, 2 jobs": read aloud. */
  title: string;
  /** Against the best day, 0 to 1. */
  size: number;
  isToday?: boolean;
  /** Left out: a day still to come, no button. */
  onPress?: (() => void) | undefined;
};

export type MonthGridProps = {
  /** Seven letters, Sunday first. */
  weekdays: readonly string[];
  /** The weekday of day 1: 0 Sunday to 6 Saturday. */
  startsOn: number;
  days: readonly MonthGridDay[];
  /** The best day, in full blue; null or left out: none. */
  top?: number | null;
};

const WEEK = 7;

/** Darker for more, in quarters of the best day. */
const SHADES = ["bg-chart-card-tint", "bg-chart-busy-2", "bg-chart-busy-3", "bg-chart-busy-4"];
const shadeOf = (size: number) => SHADES[Math.min(3, Math.floor(size * 4))] ?? "";

function lookOf(one: MonthGridDay, top: number | null): string {
  const { day, amount, size, isToday = false, onPress } = one;
  const border = isToday ? "border-2 border-text-primary" : "border";
  if (!onPress) return `${border} ${isToday ? "" : "border-border-default"} bg-bg-surface`;
  const fill = amount === null ? "bg-chart-none" : day === top ? "bg-chart-kept" : shadeOf(size);
  return `${border} ${isToday ? "" : "border-transparent"} ${fill}`;
}

export function MonthGrid({ weekdays, startsOn, days, top = null }: MonthGridProps) {
  const wide = useWide();
  if (!wide) return <Worked days={days} />;
  const places: (MonthGridDay | null)[] = [
    ...Array.from({ length: startsOn }, () => null),
    ...days,
  ];
  const weeks = Array.from({ length: Math.ceil(places.length / WEEK) }, (_, index) =>
    Array.from({ length: WEEK }, (_, place) => places[index * WEEK + place] ?? null),
  );
  return (
    // Out by the squares' own margin, so they line up with the card's title.
    <View className="-mx-0.5">
      <View aria-hidden className="flex-row pb-1">
        {weekdays.map((letter, index) => (
          <Text
            // biome-ignore lint/suspicious/noArrayIndexKey: always 7, and two letters repeat
            key={index}
            className="flex-1 text-center font-sans text-caption text-text-tertiary"
          >
            {letter}
          </Text>
        ))}
      </View>
      {weeks.map((week, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: the weeks of a month keep their place
        <View key={index} className="flex-row">
          {week.map((day, place) =>
            day ? (
              <Day key={day.day} day={day} top={top} />
            ) : (
              // biome-ignore lint/suspicious/noArrayIndexKey: an empty place before or after the month
              <View key={`none-${place}`} className="flex-1" />
            ),
          )}
        </View>
      ))}
    </View>
  );
}

function Day({ day: one, top }: { day: MonthGridDay; top: number | null }) {
  const { day, amount, title, onPress } = one;
  const [pressed, setPressed] = useState(false);
  const square = (
    <View
      className={`${pressed ? "opacity-60" : "opacity-100"} min-h-12 justify-between rounded-control px-0.5 py-1 ${lookOf(one, top)}`}
    >
      <Text
        className={`ps-0.5 font-sans text-caption leading-[16px] ${amount === null ? "text-text-tertiary" : "text-text-primary"}`}
      >
        {day}
      </Text>
      {amount === null ? null : (
        <Text
          // Only a long one shrinks a little, as "-$112" on a narrow phone.
          adjustsFontSizeToFit
          numberOfLines={1}
          className="text-end font-sans text-caption leading-[16px] font-[600] tracking-[-0.02em] tabular-nums text-text-primary"
        >
          {amount}
        </Text>
      )}
    </View>
  );
  // The gap between squares is inside the button: they are narrower than 44, so none of it is lost.
  return onPress ? (
    <Pressable
      role="button"
      aria-label={title}
      onPress={onPress}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      className="flex-1 p-0.5"
    >
      {square}
    </Pressable>
  ) : (
    <View accessible aria-label={title} className="flex-1 p-0.5">
      {square}
    </View>
  );
}

function Worked({ days }: { days: readonly MonthGridDay[] }) {
  return (
    <View>
      {days
        .filter(({ amount }) => amount !== null)
        .map((one) => (
          <WorkedDay key={one.day} {...one} />
        ))}
    </View>
  );
}

function WorkedDay({ title, onPress }: MonthGridDay) {
  const [pressed, setPressed] = useState(false);
  return (
    <Pressable
      role="button"
      onPress={onPress}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      className={`min-h-11 justify-center border-t border-border-default py-2 ${pressed ? "bg-bg-selected" : "bg-transparent"}`}
    >
      <Text className="font-sans text-body tabular-nums text-text-primary">{title}</Text>
    </Pressable>
  );
}
