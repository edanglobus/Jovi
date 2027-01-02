// Phone DayNumbers (design/v4/servlex-look, Today): two or three numbers of the day in one low card, side
// by side; one under the other with large text.
import { Text, View } from "react-native";
import { useRoomy } from "../use-roomy";

export type DayNumber = {
  label: string;
  value: string;
  /** Smaller, one under the other: "$150 before tax". */
  notes?: readonly string[];
  /** Green: money that is theirs. */
  isTheirs?: boolean;
};

export type DayNumbersProps = { items: readonly DayNumber[] };

export function DayNumbers({ items }: DayNumbersProps) {
  const roomy = useRoomy();
  const line = roomy ? "border-s border-border-default" : "border-t border-border-default";
  return (
    <View className={`rounded-sheet bg-bg-card ${roomy ? "flex-row py-2.5" : "flex-col px-3.5"}`}>
      {items.map(({ label, value, notes = [], isTheirs = false }, index) => (
        <View
          key={label}
          accessible
          className={`${roomy ? "flex-1 px-3" : "flex-row flex-wrap justify-between gap-x-3 py-2"} ${index > 0 ? line : "border-s-0"}`}
        >
          <Text className="font-sans text-body-small text-text-tertiary">{label}</Text>
          <Text
            className={`font-sans text-body font-[600] tabular-nums ${isTheirs ? "text-step-done-text" : "text-text-primary"}`}
          >
            {value}
          </Text>
          {notes.map((note) => (
            <Text
              key={note}
              className={`font-sans text-caption text-text-tertiary ${roomy ? "" : "basis-full text-end"}`}
            >
              {note}
            </Text>
          ))}
        </View>
      ))}
    </View>
  );
}
