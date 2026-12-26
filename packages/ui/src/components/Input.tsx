// Phone Input (design/v4/ux-review/phone-new-job.png): 48 high, radius 12, text 16. A label always
// names it (hide it, never drop it).
import { tokens } from "@jovi/tokens";
import { type ComponentProps, type ReactNode, useState } from "react";
import { type StyleProp, Text, TextInput, View, type ViewStyle } from "react-native";
import type { IconName } from "../icons/names";
import type { NativeProps } from "../native-props";
import { useAnnounce } from "../use-announce";
import { Icon } from "./Icon";

export type InputProps = Omit<
  NativeProps<ComponentProps<typeof TextInput>>,
  "style" | "editable" | "children" | "placeholderTextColor"
> & {
  /** Read aloud too, but for an `accessibilityLabel` that says more ("Price of Smart lock"). */
  label: string;
  /** Keeps the label for screen readers only (a search box with a placeholder). */
  hideLabel?: boolean;
  /** Icon at the start, e.g. search. */
  icon?: IconName;
  /** Inside the field before the text, e.g. a country code. It brings its own padding. */
  start?: ReactNode;
  /** A short line under the field; an error takes its place. */
  hint?: string;
  /** Across from the line under the field, e.g. a "Change name" link. */
  hintEnd?: ReactNode;
  /** Across from the label, e.g. a "Forgot password?" link. It goes under the label when large text leaves no room. */
  labelEnd?: ReactNode;
  /** Inside the field at the end, e.g. Show. */
  end?: ReactNode;
  /** Error text under the field; the line turns red. */
  error?: string;
  disabled?: boolean;
  /** Emails, phones and passwords read left to right in every language. */
  ltr?: boolean;
  /** Layout only (margin, flex), on the whole field. */
  style?: StyleProp<ViewStyle>;
};

const { text, fg } = tokens.color.semantic;

const TOP = { textAlignVertical: "top" } as const;
const LTR = { direction: "ltr" } as const;

function lineOf(error: string | undefined, focused: boolean) {
  if (error) return "border-status-danger";
  return focused ? "border-border-brand" : "border-border-strong";
}

export function Input({
  label,
  hideLabel,
  icon,
  start,
  hint,
  hintEnd,
  labelEnd,
  end,
  error,
  disabled = false,
  ltr = false,
  multiline = false,
  style,
  accessibilityHint,
  accessibilityLabel,
  onFocus,
  onBlur,
  ...props
}: InputProps) {
  const [focused, setFocused] = useState(false);
  useAnnounce(error);
  // React Native has no link from a field to its line, so the spoken hint says it.
  const spoken = [accessibilityHint, error ?? hint].filter(Boolean).join(". ");
  return (
    <View style={style} className="gap-1.5">
      {/* The field says its label itself. */}
      {hideLabel ? null : (
        <View className="flex-row flex-wrap justify-between gap-x-4">
          <Text aria-hidden className="font-sans text-label font-[500] text-text-secondary">
            {label}
          </Text>
          {labelEnd}
        </View>
      )}
      <View
        style={ltr ? LTR : undefined}
        className={`min-h-12 flex-row rounded-card border bg-bg-surface ${lineOf(error, focused)} ${disabled ? "opacity-50" : "opacity-100"}`}
      >
        {icon ? (
          <View aria-hidden className="self-center ps-4">
            <Icon name={icon} color={fg.icon} />
          </View>
        ) : null}
        {start}
        {/* Size without line height: iOS draws a one-line field with a line height too low. */}
        <TextInput
          {...props}
          multiline={multiline}
          aria-label={accessibilityLabel ?? label}
          aria-disabled={disabled}
          accessibilityHint={spoken || undefined}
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
          className={`min-w-0 flex-1 py-2 pe-4 font-sans text-[16px] text-text-primary ${icon || start ? "ps-2.5" : "ps-4"} ${multiline ? "min-h-24" : ""}`}
          // Android centers more than one line; an iPhone starts at the top.
          style={multiline ? TOP : undefined}
        />
        {end !== undefined ? <View className="self-center pe-4">{end}</View> : null}
      </View>
      {hintEnd ? (
        <View className="flex-row flex-wrap items-center justify-between gap-x-4 gap-y-1">
          <InputLine hint={hint} error={error} />
          {hintEnd}
        </View>
      ) : (
        <InputLine hint={hint} error={error} />
      )}
    </View>
  );
}

type InputLineProps = { [Key in "hint" | "error"]: string | undefined };

/** The one line under a field: its error, else its hint. */
function InputLine({ hint, error }: InputLineProps) {
  if (error) {
    return (
      <Text role="alert" aria-live="polite" className="font-sans text-caption text-status-danger">
        {error}
      </Text>
    );
  }
  return hint ? (
    <Text className="font-sans text-caption font-[400] text-text-tertiary">{hint}</Text>
  ) : null;
}
