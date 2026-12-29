// One pill of the Servlex look (design/v4/servlex-look 21, 30): white on the page, and full of color when it is
// picked. Shared by FilterChips and ChoiceChips; not in the door.
import type { StepColor } from "@jovi/shared";
import { type PressableProps, Text, View } from "react-native";
import { useColors } from "../look";
import { DimmingPressable } from "./PressArea";

type RoundPillProps = Omit<PressableProps, "children" | "style"> & {
  label: string;
  on: boolean;
  /** Left out: blue. */
  color?: StepColor | undefined;
};

export function RoundPill({ label, on, color = "accepted", ...props }: RoundPillProps) {
  const { bg, step, text } = useColors();
  return (
    <DimmingPressable {...props} className="min-h-11 min-w-11 max-w-full justify-center">
      <View
        className="min-h-9 items-center justify-center rounded-full px-4 py-1.5"
        style={{ backgroundColor: on ? step[color] : bg.card }}
      >
        <Text
          className="font-sans text-label font-[600]"
          style={{ color: on ? step.on : text.primary }}
        >
          {label}
        </Text>
      </View>
    </DimmingPressable>
  );
}
