// Phone StepGroup (design/v4/servlex-look): a title in the color of its step, then its rows in one card
// with lines that start at the words. Its rows are JobRows.

import type { StepColor } from "@jovi/shared";
import { Children, isValidElement, type ReactNode } from "react";
import { Text, View } from "react-native";
import { GroupTitle } from "./GroupTitle";
import { DimmingPressable } from "./PressArea";

export type StepGroupProps = {
  /** Left out: a card on its own, e.g. a setting. */
  title?: string;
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
  const rows = Children.toArray(children);
  const line = "ms-4 border-t border-border-default";
  return (
    <View className="gap-2">
      {title ? <GroupTitle title={title} color={color} end={end} /> : null}
      <View className="overflow-hidden rounded-sheet bg-bg-card">
        {rows.map((row, index) => (
          <View key={isValidElement(row) ? row.key : String(row)}>
            {index > 0 ? <View className={line} /> : null}
            {row}
          </View>
        ))}
        {more ? (
          <View>
            {rows.length > 0 ? <View className={line} /> : null}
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
