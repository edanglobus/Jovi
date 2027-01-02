// Figma "Components · Inputs & Search" (node 42:446): label above, helper below, an error
// replaces the helper. An optional fixed prefix sits inside the field ("+1" on Phone number).
import { useState } from "react";
import { Text, type TextInputProps, View } from "react-native";
import { themed, useColors } from "../look";
import { radius, space, textStyles } from "../tokens";
import { PlainInput } from "./PlainInput";

export interface TextFieldProps
  extends Pick<
    TextInputProps,
    | "value"
    | "onChangeText"
    | "placeholder"
    | "keyboardType"
    | "textContentType"
    | "autoComplete"
    | "autoCorrect"
    | "autoFocus"
    | "onSubmitEditing"
    | "returnKeyType"
    | "editable"
    | "maxLength"
    | "multiline"
    | "secureTextEntry"
    | "autoCapitalize"
  > {
  label: string;
  helper?: string;
  /** Shown in red instead of the helper; the field gets a red border. */
  error?: string | null;
  /** Red border without a note: one message below covers several fields (Log in, B44). */
  invalid?: boolean;
  prefix?: string;
  /** Phones and codes read left to right in every language: the field doesn't flip. */
  ltr?: boolean;
}

export function TextField({
  label,
  helper,
  error,
  invalid = false,
  prefix,
  editable = true,
  ltr = false,
  ...input
}: TextFieldProps) {
  const colors = useColors();
  const styles = useStyles();
  const [focused, setFocused] = useState(false);
  const borderColor =
    error || invalid
      ? colors.legacy.danger
      : focused
        ? colors.legacy.accent
        : colors.legacy.separator;
  const note = error ?? helper;
  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>{label}</Text>
      <View
        style={[styles.field, { borderColor }, !editable && styles.disabled, ltr && styles.ltr]}
      >
        {prefix ? <Text style={styles.prefix}>{prefix}</Text> : null}
        <PlainInput
          {...input}
          editable={editable}
          accessibilityLabel={label}
          placeholderTextColor={colors.legacy.inkFaint}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          style={[styles.input, input.multiline && styles.multiline]}
        />
      </View>
      {note ? (
        <Text
          accessibilityLiveRegion={error ? "polite" : "none"}
          style={[styles.note, error ? styles.error : null]}
        >
          {note}
        </Text>
      ) : null}
    </View>
  );
}

const useStyles = themed((colors) => ({
  wrap: { gap: space.sm, alignSelf: "stretch" },
  label: { ...textStyles.subhead, color: colors.legacy.inkMuted },
  field: {
    minHeight: 54,
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    paddingHorizontal: space.lg,
    borderWidth: 2,
    borderRadius: radius.md,
    backgroundColor: colors.legacy.surface,
  },
  disabled: { backgroundColor: colors.legacy.soft },
  ltr: { direction: "ltr" },
  prefix: { ...textStyles.body, color: colors.legacy.ink },
  input: { ...textStyles.body, flex: 1, color: colors.legacy.ink, textAlign: "auto" },
  // A long note wraps in full and the field grows with it. The min height (about three lines)
  // keeps a short note readable where the field can't grow (web shows two rows by default).
  multiline: { minHeight: 96, paddingVertical: space.md, textAlignVertical: "top" },
  note: { ...textStyles.caption, color: colors.legacy.inkMuted },
  error: { color: colors.legacy.danger },
}));
