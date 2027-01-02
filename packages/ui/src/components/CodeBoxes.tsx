// Phone CodeBoxes (design/v4/login): the emailed or texted code, one digit a box.
import { SMS_CODE_LENGTH } from "@jovi/shared";
import { StyleSheet, Text, View } from "react-native";
import { PlainInput } from "./PlainInput";

export interface CodeBoxesProps {
  digits: string;
  onChange: (typed: string) => void;
  hasError: boolean;
  editable: boolean;
  accessibilityLabel: string;
}

const BOXES = Array.from({ length: SMS_CODE_LENGTH }, (_, index) => index);

function lineOf(current: boolean, hasError: boolean) {
  if (hasError) return "border-status-danger";
  return current ? "border-border-brand" : "border-border-strong";
}

/**
 * Six boxes over one hidden input, so the keyboard, paste and iOS "From Messages" fill all of
 * them at once (textContentType oneTimeCode, Android sms-otp). Log in and email change codes.
 */
export function CodeBoxes({
  digits,
  onChange,
  hasError,
  editable,
  accessibilityLabel,
}: CodeBoxesProps) {
  return (
    <View className="flex-row gap-2" style={styles.row}>
      {BOXES.map((index) => (
        <View
          key={index}
          className={`h-14 flex-1 items-center justify-center rounded-card border bg-bg-surface ${lineOf(index === digits.length && editable, hasError)}`}
        >
          <Text className="font-sans text-heading-2 text-text-primary">{digits[index] ?? ""}</Text>
        </View>
      ))}
      <PlainInput
        value={digits}
        onChangeText={onChange}
        editable={editable}
        autoFocus
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        autoComplete="sms-otp"
        maxLength={SMS_CODE_LENGTH}
        caretHidden
        accessibilityLabel={accessibilityLabel}
        style={styles.hidden}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  // A code reads left to right in every language, so the boxes don't flip in right-to-left.
  row: { direction: "ltr" },
  // Covers the boxes so a tap anywhere opens the keyboard; the boxes show what it holds.
  hidden: { ...StyleSheet.absoluteFill, opacity: 0.02, color: "transparent" },
});
