// Phone InputRow (design/v4/new-job-any-order/phone.png): InfoRow's look for a value you type. An icon and a
// small label over the field, as one row of a GroupCard.
import { directionMark } from "@jovi/shared";
import { type ComponentProps, type ReactNode, useState } from "react";
import { Text, TextInput, View } from "react-native";
import { useNewGroups } from "../group-look";
import type { IconName } from "../icons/names";
import { useColors } from "../look";
import type { NativeProps } from "../native-props";
import { useAnnounce } from "../use-announce";
import { Icon } from "./Icon";

export type InputRowProps = Omit<
  NativeProps<ComponentProps<typeof TextInput>>,
  "style" | "editable" | "children" | "placeholderTextColor"
> & {
  /** Not on a page of the Servlex look: the label says it. */
  icon?: IconName;
  label: string;
  /** Said after the label: what is known about the value ("4 past jobs"). */
  labelNote?: string | undefined;
  /** A short line under the value; an error takes its place. */
  hint?: string | undefined;
  /** Error text under the value; the row turns red. */
  error?: string | undefined;
  /** Before the value, on its line: a country's code. */
  start?: ReactNode;
  /** At the end of the row, e.g. a "Change" link. */
  end?: ReactNode;
  /** Emails, phones and amounts read left to right in every language. */
  ltr?: boolean;
  disabled?: boolean;
  /** Read aloud in place of the label, when that says too little alone. */
  spokenLabel?: string;
};

const TOP = { textAlignVertical: "top" } as const;
/** A phone starts a line by its first letter, so an address that begins in Hebrew would turn around. */
const FROM_THE_LEFT = { writingDirection: "ltr" } as const;
const LTR = { direction: "ltr" } as const;

const fieldStyle = (value = "", multiline: boolean) => [
  multiline && TOP,
  directionMark(value) !== "" && FROM_THE_LEFT,
];

function lookOf(error: string | undefined, focused: boolean, isNew: boolean) {
  if (error) return "bg-status-danger-bg";
  if (isNew) return "bg-transparent";
  return focused ? "bg-bg-brand-subtle" : "bg-transparent";
}

export function InputRow({
  icon,
  label,
  labelNote,
  hint,
  error,
  start,
  end,
  ltr = false,
  disabled = false,
  spokenLabel,
  multiline = false,
  accessibilityHint,
  onFocus,
  onBlur,
  ...props
}: InputRowProps) {
  const colors = useColors();
  const isNew = useNewGroups();
  const [focused, setFocused] = useState(false);
  useAnnounce(error);
  const words = labelNote ? `${label}, ${labelNote}` : label;
  // React Native has no link from a field to its line, so the spoken hint says it.
  const spoken = [accessibilityHint, error ?? hint].filter(Boolean).join(". ");
  return (
    <View
      className={`min-h-11 flex-row items-center gap-3 px-4 py-[9px] ${lookOf(error, focused, isNew)} ${disabled ? "opacity-50" : "opacity-100"}`}
    >
      {isNew || !icon ? null : (
        <View aria-hidden>
          <Icon name={icon} color={focused ? colors.text.link : colors.fg.icon} />
        </View>
      )}
      <View className="min-w-0 flex-1">
        {/* The field says its label itself. */}
        <Text
          aria-hidden
          className={`font-sans text-body-small ${focused ? "text-text-link" : "text-text-tertiary"}`}
        >
          {words}
        </Text>
        <View className="flex-row items-center gap-2" style={ltr ? LTR : undefined}>
          {start}
          {/* Size without line height: iOS draws a one-line field with a line height too low. */}
          <TextInput
            {...props}
            multiline={multiline}
            aria-label={spokenLabel ?? words}
            aria-disabled={disabled}
            editable={!disabled}
            accessibilityHint={spoken || undefined}
            placeholderTextColor={colors.text.tertiary}
            onFocus={(event) => {
              setFocused(true);
              onFocus?.(event);
            }}
            onBlur={(event) => {
              setFocused(false);
              onBlur?.(event);
            }}
            className="min-h-7 min-w-0 flex-1 p-0 font-sans text-[16px] font-[500] text-text-primary"
            // Android centers more than one line; an iPhone starts at the top.
            style={fieldStyle(props.value, multiline)}
          />
        </View>
        {error ? (
          <Text
            role="alert"
            aria-live="polite"
            className="font-sans text-caption text-status-danger"
          >
            {error}
          </Text>
        ) : null}
        {hint && !error ? (
          <Text className="font-sans text-caption font-[400] text-text-tertiary">{hint}</Text>
        ) : null}
      </View>
      {end}
    </View>
  );
}
