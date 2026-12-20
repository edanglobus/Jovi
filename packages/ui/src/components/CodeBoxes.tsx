import { SMS_CODE_LENGTH } from "@jovi/shared";
import { StyleSheet, Text, TextInput, View } from "react-native";
import { colors, radius, space, textStyles } from "../tokens";

// From the Figma code boxes (Log in / Email code, L.4); no token fits them.
const BOX_WIDTH = 44;
const BOX_HEIGHT = 58;
const DASH_WIDTH = 10;
const DASH_HEIGHT = 2;

export interface CodeBoxesProps {
  digits: string;
  onChange: (typed: string) => void;
  hasError: boolean;
  editable: boolean;
  accessibilityLabel: string;
}

const BOXES = Array.from({ length: SMS_CODE_LENGTH }, (_, index) => index);
const HALF = SMS_CODE_LENGTH / 2;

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
    <View style={styles.row}>
      {BOXES.map((index) => (
        <View key={index} style={styles.slot}>
          {index === HALF ? <View style={styles.dash} /> : null}
          <View
            style={[
              styles.box,
              index === digits.length && editable && styles.current,
              hasError && styles.error,
            ]}
          >
            <Text style={styles.digit}>{digits[index] ?? ""}</Text>
          </View>
        </View>
      ))}
      <TextInput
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
  row: { flexDirection: "row", alignItems: "center", gap: space.sm, direction: "ltr" },
  slot: { flexDirection: "row", alignItems: "center", gap: space.sm },
  dash: {
    width: DASH_WIDTH,
    height: DASH_HEIGHT,
    backgroundColor: colors.separator,
  },
  box: {
    width: BOX_WIDTH,
    height: BOX_HEIGHT,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: colors.separator,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
  },
  current: { borderColor: colors.accent },
  error: { borderColor: colors.danger },
  digit: { ...textStyles.numberL, color: colors.ink },
  // Covers the boxes so a tap anywhere opens the keyboard; the boxes show what it holds.
  hidden: { ...StyleSheet.absoluteFill, opacity: 0.02, color: "transparent" },
});
