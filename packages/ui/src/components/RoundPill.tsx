// One pill of the Servlex look (design/v4/servlex-look 21, 30): white on the page, and full of color when it is
// picked. Shared by FilterChips and ChoiceChips; not in the door.
import type { StepColor } from "@jovi/shared";
import { type PressableProps, Text, View } from "react-native";
import { useColors } from "../look";
import { Avatar } from "./Avatar";
import { DimmingPressable } from "./PressArea";

type RoundPillProps = Omit<PressableProps, "children" | "style"> & {
  label: string;
  on: boolean;
  /** Whose letters stand before the words. */
  avatar?: string;
  /** Stands on a white card, so it takes the page's gray to be seen. */
  onCard?: boolean;
  /** Left out: blue. */
  color?: StepColor | undefined;
};

export function RoundPill({
  label,
  on,
  avatar,
  onCard = false,
  color = "accepted",
  ...props
}: RoundPillProps) {
  const { bg, step, text } = useColors();
  return (
    <DimmingPressable {...props} className="min-h-11 min-w-11 max-w-full justify-center">
      <View
        className={`min-h-9 flex-row items-center justify-center gap-2 rounded-full py-1.5 pe-4 ${avatar ? "ps-1.5" : "ps-4"}`}
        style={{ backgroundColor: on ? step[color] : onCard ? bg.page : bg.card }}
      >
        {avatar ? (
          <View aria-hidden>
            <Avatar name={avatar} size="sm" />
          </View>
        ) : null}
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
