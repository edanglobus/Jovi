// Phone Input (design/v4/ux-review/phone-new-job.png): 48 high, radius 12, text 16. A label always
// names it (hide it, never drop it).
import { type ComponentProps, type ReactNode, useState } from "react";
import { type StyleProp, Text, TextInput, View, type ViewStyle } from "react-native";
import { useNewGroups } from "../group-look";
import type { IconName } from "../icons/names";
import { useColors } from "../look";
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
  /** On a page of the Servlex look: a white field with no line until it is typed in, as its cards. */
  isCard?: boolean;
  /** Layout only (margin, flex), on the whole field. */
  style?: StyleProp<ViewStyle>;
};

const TOP = { textAlignVertical: "top" } as const;
const LTR = { direction: "ltr" } as const;

/** The search box of the Servlex look: a quiet gray field with no line until it is typed in. */
const QUIET = "border-transparent bg-bg-selected";
const CARD = "border-transparent bg-bg-card";

function lineOf(error: string | undefined, focused: boolean) {
  if (error) return "border-status-danger";
  return focused ? "border-border-brand" : "border-border-strong";
}

type Ground = {
  focused: boolean;
  error: string | undefined;
  icon: IconName | undefined;
  isCard: boolean;
};

/** The field's color and line. */
function useGround({ focused, error, icon, isCard }: Ground): string {
  const isResting = useNewGroups() && !focused && !error;
  if (isResting && icon === "search") return QUIET;
  if (isResting && isCard) return CARD;
  return `bg-bg-surface ${lineOf(error, focused)}`;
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
  isCard = false,
  multiline = false,
  style,
  accessibilityHint,
  accessibilityLabel,
  onFocus,
  onBlur,
  ...props
}: InputProps) {
  const colors = useColors();
  const [focused, setFocused] = useState(false);
  const ground = useGround({ focused, error, icon, isCard });
  const height = useNewGroups() && icon === "search" ? "min-h-11" : "min-h-12";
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
        className={`${height} flex-row rounded-card border ${ground} ${disabled ? "opacity-50" : "opacity-100"}`}
      >
        {icon ? (
          <View aria-hidden className="self-center ps-4">
            <Icon name={icon} color={colors.fg.icon} />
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
          placeholderTextColor={colors.text.quaternary}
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
