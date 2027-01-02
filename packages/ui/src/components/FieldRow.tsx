// Phone FieldRow (design/v4/servlex-look/new-job-and-who-goes, 1): one thing to type, as a row of a FieldGroup. Its
// name stands in the empty row, so there is no label over it; a press anywhere on the row starts typing.
import { directionMark } from "@jovi/shared";
import { type ComponentProps, type ComponentRef, type RefObject, useRef, useState } from "react";
import { Text, type TextInput, View } from "react-native";
import type { JobTypeIconName } from "../icons/job-type-names";
import type { IconName } from "../icons/names";
import { useColors } from "../look";
import type { NativeProps } from "../native-props";
import { useAnnounce } from "../use-announce";
import { Icon } from "./Icon";
import { PlainInput } from "./PlainInput";
import { DimmingPressable } from "./PressArea";
import { RowButton } from "./RowButton";

export type FieldRowProps = Omit<
  NativeProps<ComponentProps<typeof TextInput>>,
  "style" | "editable" | "children" | "placeholderTextColor" | "multiline" | "ref"
> & {
  icon: IconName | JobTypeIconName;
  label: string;
  /** A short line under the value. */
  hint?: string | undefined;
  /** What is wrong, in red across from the value, which stays as typed. */
  error?: string | undefined;
  /** An empty row that most jobs don't need: "Add" at its end. */
  add?: string | undefined;
  /** In place of the name while the row is empty ("Usually $120 to $220"). */
  usual?: string | undefined;
  /** Phones and amounts read left to right in every language. */
  ltr?: boolean;
  ref?: RefObject<ComponentRef<typeof TextInput> | null> | undefined;
};

const LTR = { direction: "ltr" } as const;
const FROM_THE_LEFT = { writingDirection: "ltr" } as const;

function TypingLine({ isWrong }: { isWrong: boolean }) {
  return (
    <View
      aria-hidden
      pointerEvents="none"
      className={`absolute inset-1 rounded-card border ${isWrong ? "border-status-danger" : "border-border-focus"}`}
    />
  );
}

export function FieldRow({
  icon,
  label,
  hint,
  error,
  add,
  usual,
  ltr = false,
  ref,
  onFocus,
  onBlur,
  ...props
}: FieldRowProps) {
  const { text, fg, status } = useColors();
  const own = useRef<ComponentRef<typeof TextInput>>(null);
  const field = ref ?? own;
  const [focused, setFocused] = useState(false);
  useAnnounce(error);
  const isEmpty = !props.value;
  const start = () => field.current?.focus();
  return (
    // The field inside is what a screen reader stops at.
    <DimmingPressable
      accessible={false}
      onPress={start}
      className="min-h-12 justify-center px-4 py-1.5"
    >
      {focused ? <TypingLine isWrong={Boolean(error)} /> : null}
      <View className="flex-row flex-wrap items-center gap-x-3">
        <View aria-hidden>
          <Icon name={icon} size={20} color={error ? status.danger : fg.brand} />
        </View>
        <View className="min-w-0 shrink grow basis-32" style={ltr ? LTR : undefined}>
          <PlainInput
            {...props}
            ref={field}
            aria-label={label}
            accessibilityHint={[error ?? hint, isEmpty && usual].filter(Boolean).join(". ")}
            placeholder={usual ?? label}
            placeholderTextColor={text.tertiary}
            onFocus={(event) => {
              setFocused(true);
              onFocus?.(event);
            }}
            onBlur={(event) => {
              setFocused(false);
              onBlur?.(event);
            }}
            className="min-h-9 p-0 font-sans text-[16px] font-[500] text-text-primary"
            // A phone starts a line by its first letter, so an address that begins in Hebrew would turn around.
            style={directionMark(props.value ?? "") !== "" ? FROM_THE_LEFT : undefined}
          />
        </View>
        {error ? (
          <Text
            role="alert"
            aria-live="polite"
            className="font-sans text-label font-[500] text-status-danger"
          >
            {error}
          </Text>
        ) : null}
        {add && isEmpty && !focused && !error ? (
          <RowButton icon="plus" aria-label={`${add}: ${label}`} onPress={start}>
            {add}
          </RowButton>
        ) : null}
      </View>
      {hint && !error ? (
        <Text className="ps-8 pb-1 font-sans text-caption font-[400] text-text-tertiary">
          {hint}
        </Text>
      ) : null}
    </DimmingPressable>
  );
}
