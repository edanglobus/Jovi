// Phone AmountInput (design/v4/ux-review/phone-close-job.png): the one amount a page is about, big and
// in the middle, typed on the phone's number keys.

import { Text, TextInput, View } from "react-native";
import { useColors } from "../look";

export type AmountInputProps = {
  /** Over the amount, and its name for a screen reader. */
  label: string;
  /** What is typed, with its currency sign; the app decides what a key does. */
  value: string;
  onChangeText: (text: string) => void;
  /** An empty amount ("$0.00"). */
  placeholder: string;
  disabled?: boolean;
};

const TEXT = { textAlign: "center", fontVariant: ["tabular-nums"] } as const;

export function AmountInput({
  label,
  value,
  onChangeText,
  placeholder,
  disabled = false,
}: AmountInputProps) {
  const colors = useColors();
  return (
    <View className="items-center gap-1">
      {/* The field says its label itself. */}
      <Text aria-hidden className="font-sans text-body-small text-text-tertiary">
        {label}
      </Text>
      <TextInput
        aria-label={label}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.text.tertiary}
        editable={!disabled}
        inputMode="decimal"
        // A new press types the amount again, as a calculator does.
        selectTextOnFocus
        maxLength={12}
        style={TEXT}
        className="min-h-14 w-full py-0 font-sans text-display text-text-primary"
      />
    </View>
  );
}
