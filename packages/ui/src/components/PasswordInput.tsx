// Phone PasswordInput (design/v4/login): Input with Show and Hide. Words, not an eye: no guessing.
import { useState } from "react";
import { Input, type InputProps } from "./Input";
import { TextLink } from "./TextLink";

export type PasswordInputProps = Omit<
  InputProps,
  "secureTextEntry" | "end" | "icon" | "hideLabel" | "ltr"
> & {
  /** The button's word while the text is hidden, e.g. "Show". */
  showLabel: string;
  /** And while it shows, e.g. "Hide". */
  hideLabel: string;
  /** The form is on its way: the text hides again. */
  sending?: boolean;
};

export function PasswordInput({ showLabel, hideLabel, sending, ...props }: PasswordInputProps) {
  const [shown, setShown] = useState(false);
  // Sent or emptied, it never stays readable on the screen.
  if (shown && (sending || props.value === "")) setShown(false);
  const word = shown ? hideLabel : showLabel;
  return (
    <Input
      autoCapitalize="none"
      autoCorrect={false}
      {...props}
      ltr
      secureTextEntry={!shown}
      end={
        <TextLink aria-label={`${word}, ${props.label}`} onPress={() => setShown(!shown)}>
          {word}
        </TextLink>
      }
    />
  );
}
