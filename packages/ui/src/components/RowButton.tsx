// Phone RowButton (B1025, design/v4/servlex-look 75): the small button beside a row that changes it. A thin line, an
// icon and the word. The press area is a real 44 high; the negative margins give the room back.
import { Text, View } from "react-native";
import type { IconName } from "../icons/names";
import { useColors } from "../look";
import { Icon } from "./Icon";
import { DimmingPressable } from "./PressArea";

export type RowButtonProps = {
  /** The word: "Change". */
  children: string;
  /** What the press does: a pencil changes, a plus adds, a check is done. */
  icon?: IconName | undefined;
  /** What it changes, for a screen reader: "Change the tech". */
  "aria-label"?: string | undefined;
  disabled?: boolean;
  onPress: () => void;
};

export function RowButton({
  children,
  icon = "pencil",
  disabled = false,
  ...props
}: RowButtonProps) {
  const colors = useColors();
  return (
    <DimmingPressable
      role="button"
      {...props}
      disabled={disabled}
      aria-disabled={disabled}
      className="-my-1.5 min-h-11 shrink-0 justify-center"
    >
      <View
        className={`min-h-8 flex-row items-center gap-1.5 rounded-full border border-border-strong bg-bg-card px-3 py-1 ${disabled ? "opacity-45" : "opacity-100"}`}
      >
        <View aria-hidden>
          <Icon name={icon} size={14} color={colors.text.primary} />
        </View>
        <Text className="font-sans text-label font-[600] text-text-primary">{children}</Text>
      </View>
    </DimmingPressable>
  );
}
