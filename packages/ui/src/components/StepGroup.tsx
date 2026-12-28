// Phone StepGroup (design/v4/servlex-look): a title in the color of its step, then its rows in one card
// with lines that start at the words. Its rows are JobRows.

import type { StepColor } from "@jovi/shared";
import { Children, isValidElement, type ReactNode } from "react";
import { Text, View } from "react-native";
import { useColors } from "../look";
import { DimmingPressable } from "./PressArea";

export type StepGroupProps = {
  title: string;
  /** Left out: black, for what is at no step ("Tomorrow"). */
  color?: StepColor | undefined;
  /** At the end of the title's line: "You made $33.25". */
  end?: string | undefined;
  /** Rows, one by one or a list; not in one fragment. */
  children?: ReactNode;
  /** Under the rows: "Show 4 more". */
  more?: { label: string; onPress: () => void } | undefined;
};

export function StepGroup({ title, color, end, children, more }: StepGroupProps) {
  const { step, text } = useColors();
  const rows = Children.toArray(children);
  const line = "ms-4 border-t border-border-default";
  return (
    <View className="gap-2">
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
      <View className="overflow-hidden rounded-sheet bg-bg-card">
        {rows.map((row, index) => (
          <View key={isValidElement(row) ? row.key : String(row)}>
            {index > 0 ? <View className={line} /> : null}
            {row}
          </View>
        ))}
        {more ? (
          <View>
            <View className={line} />
            <DimmingPressable
              role="button"
              onPress={more.onPress}
              className="min-h-11 items-center justify-center px-4 py-2"
            >
              <Text className="font-sans text-body font-[500] text-text-link">{more.label}</Text>
            </DimmingPressable>
          </View>
        ) : null}
      </View>
    </View>
  );
}
