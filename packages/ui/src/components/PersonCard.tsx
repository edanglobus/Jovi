// Phone PersonCard (B997, design/v4/servlex-look): who is logged in, on the blue of the look.
import { initialsOf } from "@jovi/shared";
import { Text, View } from "react-native";
import { DayBlue } from "./DayBlue";
import { DimmingPressable } from "./PressArea";

export type PersonCardProps = {
  name: string;
  /** Their business. */
  line?: string | undefined;
  /** What a screen reader says for the press. */
  spoken: string;
  onPress: () => void;
};

export function PersonCard({ name, line, spoken, onPress }: PersonCardProps) {
  return (
    <DimmingPressable role="button" aria-label={spoken} onPress={onPress}>
      <View className="flex-row items-center gap-3 overflow-hidden rounded-[20px] bg-day-middle px-4 py-3.5">
        <DayBlue />
        <View aria-hidden className="size-10 items-center justify-center rounded-full">
          <View className="absolute inset-0 rounded-full bg-day-text opacity-20" />
          <Text allowFontScaling={false} className="font-sans text-label text-day-text">
            {initialsOf(name)}
          </Text>
        </View>
        <View className="min-w-0 flex-1">
          <Text numberOfLines={1} className="font-sans text-body font-[600] text-day-text">
            {name}
          </Text>
          {line ? (
            <Text numberOfLines={1} className="font-sans text-body-small text-day-soft">
              {line}
            </Text>
          ) : null}
        </View>
      </View>
    </DimmingPressable>
  );
}
