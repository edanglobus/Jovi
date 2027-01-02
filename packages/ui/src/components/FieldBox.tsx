// Phone FieldBox (B1000, design/v4/servlex-look, picture 69): one thing to type as a box of its own, with its icon
// and name inside, so it is clear that it can be typed in. Blue while it is typed in; a check once it is filled in.
import { useState } from "react";
import { View } from "react-native";
import type { IconName } from "../icons/names";
import { useColors } from "../look";
import { Icon } from "./Icon";
import { InputRow, type InputRowProps } from "./InputRow";

export type FieldBoxProps = InputRowProps & {
  icon: IconName;
  /** The place to start: blue before anything is typed. */
  isStart?: boolean;
  /** Filled in, and right. */
  isDone?: boolean;
};

function lineOf(isBlue: boolean, error: string | undefined) {
  if (error) return "border-status-danger";
  return isBlue ? "border-border-focus" : "border-border-default";
}

export function FieldBox({
  icon,
  isStart = false,
  isDone = false,
  end,
  onFocus,
  onBlur,
  ...row
}: FieldBoxProps) {
  const { fg, status } = useColors();
  const [focused, setFocused] = useState(false);
  const isBlue = focused || isStart;
  const isChecked = isDone && !focused && !row.error;
  return (
    <View
      className={`flex-row items-center overflow-hidden rounded-sheet border bg-bg-card py-px ps-[15px] pe-px ${lineOf(isBlue, row.error)}`}
    >
      <View aria-hidden>
        <Icon name={icon} size={20} color={isBlue ? fg.brand : fg.icon} />
      </View>
      <View className="-ms-1 min-w-0 flex-1">
        <InputRow
          {...row}
          end={
            end ??
            (isChecked ? (
              <View aria-hidden>
                <Icon name="check" size={18} color={status.success} />
              </View>
            ) : null)
          }
          onFocus={(event) => {
            setFocused(true);
            onFocus?.(event);
          }}
          onBlur={(event) => {
            setFocused(false);
            onBlur?.(event);
          }}
        />
      </View>
    </View>
  );
}
