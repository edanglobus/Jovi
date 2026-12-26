// Phone Checkbox (Figma 287:36): the web's 16 box; the whole row, at least 44 by 44, is the target.
import { type ComponentProps, useState } from "react";
import { type Pressable, type StyleProp, Text, View, type ViewStyle } from "react-native";
import { useColors } from "../look";
import type { NativeProps } from "../native-props";
import { Icon } from "./Icon";
import { DimmingPressable } from "./PressArea";

export type CheckboxProps = Omit<
  NativeProps<ComponentProps<typeof Pressable>>,
  "children" | "style" | "onPress"
> & {
  label: string;
  /** Keeps the label for screen readers only (a table row's box). */
  hideLabel?: boolean;
  checked?: boolean;
  defaultChecked?: boolean;
  onCheckedChange?: (checked: boolean) => void;
  /** Some, not all, picked: read as mixed, minus icon. A press gives `true`. */
  indeterminate?: boolean;
  /** Layout only (margin, flex). */
  style?: StyleProp<ViewStyle>;
};

export function Checkbox({
  label,
  hideLabel,
  checked,
  defaultChecked = false,
  onCheckedChange,
  indeterminate = false,
  disabled,
  ...props
}: CheckboxProps) {
  const colors = useColors();
  const [own, setOwn] = useState(defaultChecked);
  const on = checked ?? own;
  const filled = on || indeterminate;
  const change = () => {
    const next = indeterminate || !on;
    setOwn(next);
    onCheckedChange?.(next);
  };
  return (
    <DimmingPressable
      {...props}
      role="checkbox"
      aria-label={label}
      aria-checked={indeterminate ? "mixed" : on}
      aria-disabled={Boolean(disabled)}
      disabled={disabled}
      onPress={change}
      className={`min-h-11 min-w-11 flex-row items-center gap-3 ${hideLabel ? "justify-center" : "justify-start"} ${disabled ? "opacity-50" : "opacity-100"}`}
    >
      <View
        aria-hidden
        className={`size-4 shrink-0 items-center justify-center rounded-[4px] border ${filled ? "border-fg-brand bg-fg-brand" : "border-border-strong bg-bg-surface"}`}
      >
        {filled ? (
          <Icon name={indeterminate ? "minus" : "check"} size={12} color={colors.text.onAction} />
        ) : null}
      </View>
      {hideLabel ? null : (
        <Text className="shrink font-sans text-body text-text-primary">{label}</Text>
      )}
    </DimmingPressable>
  );
}
