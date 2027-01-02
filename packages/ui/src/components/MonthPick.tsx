// Phone MonthPick (design/v4/servlex-look/new-job-and-who-goes, 1): a small month to pick a day in. Monday first;
// what has passed can't be picked. The words and the days come from the caller.
import { Text, View } from "react-native";
import { useColors } from "../look";
import { Icon } from "./Icon";
import { DimmingPressable } from "./PressArea";

export type PickDay = {
  day: string;
  date: number;
  /** Read aloud: "Tuesday, January 5". */
  title: string;
  isToday: boolean;
  isPast: boolean;
};

export type MonthPickProps = {
  /** "January 2027". */
  title: string;
  /** Seven letters, Monday first. */
  weekdays: readonly string[];
  /** Empty places before day 1. */
  startsAfter: number;
  days: readonly PickDay[];
  picked: string;
  onPick: (day: string) => void;
  /** `onPress` left out: there is no day to pick that way. */
  before: { label: string; onPress?: (() => void) | undefined };
  after: { label: string; onPress: () => void };
};

const SEVENTH = { width: `${100 / 7}%` } as const;

export function MonthPick({
  title,
  weekdays,
  startsAfter,
  days,
  picked,
  onPick,
  before,
  after,
}: MonthPickProps) {
  return (
    <View className="rounded-sheet bg-bg-card px-2 pb-2">
      <View className="flex-row items-center">
        <Turn {...before} icon="chevron-back" />
        <Text
          role="heading"
          aria-live="polite"
          className="flex-1 text-center font-sans text-body font-[600] text-text-primary"
        >
          {title}
        </Text>
        <Turn {...after} icon="chevron-forward" />
      </View>
      <View aria-hidden className="flex-row">
        {weekdays.map((letter, index) => (
          <Text
            // biome-ignore lint/suspicious/noArrayIndexKey: always 7, and two letters repeat
            key={index}
            style={SEVENTH}
            className="pb-1 text-center font-sans text-caption text-text-tertiary"
          >
            {letter}
          </Text>
        ))}
      </View>
      <View role="radiogroup" aria-label={title} className="flex-row flex-wrap">
        {startsAfter > 0 ? <View style={{ width: `${(startsAfter * 100) / 7}%` }} /> : null}
        {days.map((one) => (
          <Day key={one.day} {...one} isPicked={one.day === picked} onPick={onPick} />
        ))}
      </View>
    </View>
  );
}

function Turn({
  label,
  icon,
  onPress,
}: MonthPickProps["before"] & { icon: "chevron-back" | "chevron-forward" }) {
  const { text } = useColors();
  return (
    <DimmingPressable
      role="button"
      aria-label={label}
      disabled={!onPress}
      aria-disabled={!onPress}
      onPress={onPress}
      className={`size-11 items-center justify-center ${onPress ? "opacity-100" : "opacity-30"}`}
    >
      <Icon name={icon} size={20} color={text.link} />
    </DimmingPressable>
  );
}

function dayColor({ isPicked, isPast, isToday }: { [Key in string]: boolean }): string {
  if (isPicked) return "text-text-on-action";
  if (isPast) return "text-text-quaternary";
  return isToday ? "text-text-link" : "text-text-primary";
}

function Day({
  day,
  date,
  title,
  isToday,
  isPast,
  isPicked,
  onPick,
}: PickDay & { isPicked: boolean; onPick: (day: string) => void }) {
  return (
    <DimmingPressable
      role="radio"
      aria-label={title}
      aria-checked={isPicked}
      disabled={isPast}
      aria-disabled={isPast}
      onPress={() => onPick(day)}
      style={SEVENTH}
      className="h-10 items-center justify-center"
    >
      <View
        className={`size-9 items-center justify-center rounded-full ${isPicked ? "bg-action-primary" : ""}`}
      >
        <Text
          maxFontSizeMultiplier={1.4}
          className={`font-sans text-[16px] leading-[20px] tabular-nums ${isPicked || isToday ? "font-[600]" : ""} ${dayColor({ isPicked, isPast, isToday })}`}
        >
          {date}
        </Text>
      </View>
    </DimmingPressable>
  );
}
