// Phone SideField (design/v4/servlex-look/new-job-and-who-goes, 2): a row of a sheet's GroupCard, its name at the
// start and what is typed at the end.
import { type ComponentProps, type ComponentRef, useRef } from "react";
import { Text, type TextInput, View } from "react-native";
import { useColors } from "../look";
import type { NativeProps } from "../native-props";
import { useAnnounce } from "../use-announce";
import { PlainInput } from "./PlainInput";
import { DimmingPressable } from "./PressArea";

export type SideFieldProps = Omit<
  NativeProps<ComponentProps<typeof TextInput>>,
  "style" | "editable" | "children" | "placeholderTextColor" | "ref"
> & {
  label: string;
  error?: string | undefined;
  /** Blue, as words to press: nothing is typed yet ("Add"). */
  placeholder: string;
};

export function SideField({ label, error, placeholder, ...props }: SideFieldProps) {
  const { text } = useColors();
  // A field of more lines starts at its top, not in the middle beside its name.
  const room = props.multiline ? "px-0 py-2" : "p-0";
  const field = useRef<ComponentRef<typeof TextInput>>(null);
  useAnnounce(error);
  return (
    <DimmingPressable
      accessible={false}
      onPress={() => field.current?.focus()}
      className="min-h-12 justify-center px-4 py-1.5"
    >
      <View className="flex-row flex-wrap items-center gap-x-4">
        {/* The field says its name itself. */}
        <Text aria-hidden className="font-sans text-body text-text-secondary">
          {label}
        </Text>
        <PlainInput
          {...props}
          ref={field}
          aria-label={label}
          accessibilityHint={error}
          placeholder={placeholder}
          placeholderTextColor={text.tertiary}
          className={`min-h-9 min-w-0 shrink grow basis-32 ${room} text-right font-sans text-[16px] font-[500] text-text-primary`}
        />
      </View>
      {error ? (
        <Text
          role="alert"
          aria-live="polite"
          className="pb-1 text-right font-sans text-caption text-status-danger"
        >
          {error}
        </Text>
      ) : null}
    </DimmingPressable>
  );
}
