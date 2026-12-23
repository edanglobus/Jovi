// Phone OutlineRows (design/v4/empty-states), the web's twin: the shape of the rows to come, under an
// `EmptyRow`. Still and fading out, so it never reads as loading; silent to screen readers.
import type { ReactNode } from "react";
import { Text, View } from "react-native";

/** How much of each row is left, and how long its two lines are. */
const ROWS = [
  { opacity: 0.9, top: "62%", bottom: "44%" },
  { opacity: 0.6, top: "48%", bottom: "58%" },
  { opacity: 0.35, top: "56%", bottom: "38%" },
  { opacity: 0.15, top: "44%", bottom: "50%" },
] as const;

export type OutlineRowsProps = {
  /** 1 to 4. */
  rows?: number;
  /** A circle before the lines: rows of people. */
  avatar?: boolean;
  /** Decoration over the last rows, which have faded out. Silent; `words` go under it. */
  picture?: ReactNode;
  words?: string;
};

export function OutlineRows({ rows = 3, avatar = false, picture, words }: OutlineRowsProps) {
  return (
    <View>
      <View aria-hidden>
        {ROWS.slice(0, rows).map(({ opacity, top, bottom }, index) => (
          <View
            key={opacity}
            style={{ opacity }}
            className={`h-16 flex-row items-center gap-3 px-4 ${index > 0 ? "border-t border-border-default" : "border-t-0"}`}
          >
            {avatar ? <View className="size-9 rounded-full bg-bg-selected" /> : null}
            <View className="flex-1 gap-2">
              <View className="h-[9px] rounded-full bg-border-default" style={{ width: top }} />
              <View className="h-[7px] rounded-full bg-bg-selected" style={{ width: bottom }} />
            </View>
            <View className="h-[9px] w-11 rounded-full bg-border-default" />
          </View>
        ))}
      </View>
      {picture ? (
        <View className="-mt-20 items-center gap-1 px-4 pb-6">
          <View aria-hidden>{picture}</View>
          {words ? (
            <Text role="heading" className="text-center font-sans text-heading-2 text-text-primary">
              {words}
            </Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
