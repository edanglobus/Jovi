// Phone Input (design/v4/ux-review/phone-new-job.png): 48 high, radius 12, text 16. A label always
// names it (hide it, never drop it).
import { tokens } from "@jovi/tokens";
import { type ComponentProps, useState } from "react";
import { type StyleProp, Text, TextInput, View, type ViewStyle } from "react-native";
import type { IconName } from "../icons/names";
import type { NativeProps } from "../native-props";
import { Icon } from "./Icon";

export type InputProps = Omit<
  NativeProps<ComponentProps<typeof TextInput>>,
  "style" | "editable" | "children" | "placeholderTextColor"
> & {
  label: string;
  /** Keeps the label for screen readers only (a search box with a placeholder). */
  hideLabel?: boolean;
  /** Icon at the start, e.g. search. */
  icon?: IconName;
  /** Error text under the field; the line turns red. */
  error?: string;
  disabled?: boolean;
  /** Layout only (margin, flex), on the whole field. */
  style?: StyleProp<ViewStyle>;
};

const { text, fg } = tokens.color.semantic;

function lineOf(error: string | undefined, focused: boolean) {
  if (error) return "border-status-danger";
  return focused ? "border-border-brand" : "border-border-strong";
}

export function Input({
  label,
  hideLabel,
  icon,
  error,
  disabled = false,
  style,
  accessibilityHint,
  onFocus,
  onBlur,
  ...props
}: InputProps) {
  const [focused, setFocused] = useState(false);
  // React Native has no link from a field to its error, so the hint says it.
  const hint = [accessibilityHint, error].filter(Boolean).join(". ");
  return (
    <View style={style} className="gap-1.5">
      {/* The field says its label itself. */}
      {hideLabel ? null : (
        <Text aria-hidden className="font-sans text-label font-[500] text-text-secondary">
          {label}
        </Text>
      )}
      <View
        className={`min-h-12 flex-row rounded-card border bg-bg-surface ${lineOf(error, focused)} ${disabled ? "opacity-50" : "opacity-100"}`}
      >
        {icon ? (
          <View aria-hidden className="self-center ps-4">
            <Icon name={icon} color={fg.icon} />
          </View>
        ) : null}
        {/* Size without line height: iOS draws a one-line field with a line height too low. */}
        <TextInput
          {...props}
          aria-label={label}
          aria-disabled={disabled}
          accessibilityHint={hint || undefined}
          editable={!disabled}
          placeholderTextColor={text.quaternary}
          onFocus={(event) => {
            setFocused(true);
            onFocus?.(event);
          }}
          onBlur={(event) => {
            setFocused(false);
            onBlur?.(event);
          }}
          className={`min-w-0 flex-1 py-2 pe-4 font-sans text-[16px] text-text-primary ${icon ? "ps-2.5" : "ps-4"}`}
        />
      </View>
      {error ? (
        <Text aria-live="polite" className="font-sans text-caption text-status-danger">
          {error}
        </Text>
      ) : null}
    </View>
  );
}
