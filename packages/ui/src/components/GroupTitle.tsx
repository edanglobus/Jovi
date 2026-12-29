// The line over a group of Today (design/v4/servlex-look): its name in the color of its step, and a few words at
// the end. Shared by StepGroup and OfferRail; not in the door.
import type { StepColor } from "@jovi/shared";
import { Text, View } from "react-native";
import { useColors } from "../look";

type GroupTitleProps = {
  title: string;
  color?: StepColor | undefined;
  end?: string | undefined;
};

export function GroupTitle({ title, color, end }: GroupTitleProps) {
  const { step, text } = useColors();
  return (
    <View className="flex-row flex-wrap items-baseline justify-between gap-x-3 px-1">
      <Text
        role="heading"
        className="shrink font-sans text-title leading-[24px]"
        style={{ color: color ? step[`${color}Text`] : text.primary }}
      >
        {title}
      </Text>
      {end ? (
        <Text className="font-sans text-body-small tabular-nums text-text-secondary">{end}</Text>
      ) : null}
    </View>
  );
}
