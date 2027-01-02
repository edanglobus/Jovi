// The text field all other fields are made of. Take `TextInput` from React Native only here.
// Spec: agent-os/specs/2027-01-02-0100-steady-forms
import { type ComponentProps, use } from "react";
import { StyleSheet, TextInput, type TextStyle } from "react-native";
import { FieldFocus } from "../field-focus";

/**
 * An iPhone uses a field again after its page is gone, and it keeps the letter spacing and line height of the
 * page before where the new one says nothing. So each field says both: a set alignment clears the line height.
 */
const OWN_TEXT = { letterSpacing: 0, textAlign: "auto" } as const;

/** An iPhone draws the words of a one-line field with a line height too low. */
function withoutLineHeight(style: ComponentProps<typeof TextInput>["style"]): TextStyle {
  const { lineHeight: _, ...rest } = StyleSheet.flatten(style) ?? {};
  return rest;
}

/** In `className` give it a text size without a line height (`text-[16px]`). */
export function PlainInput({
  style,
  onFocus,
  multiline = false,
  ...props
}: ComponentProps<typeof TextInput>) {
  const tellPage = use(FieldFocus);
  return (
    <TextInput
      {...props}
      multiline={multiline}
      onFocus={(event) => {
        tellPage?.();
        onFocus?.(event);
      }}
      style={[OWN_TEXT, multiline ? style : withoutLineHeight(style)]}
    />
  );
}
