// Phone PasswordInput (design/v4/login): Input with Show and Hide. Words, not an eye: no guessing.
import { useState } from "react";
import { Input, type InputProps } from "./Input";
import { TextLink } from "./TextLink";

export type PasswordInputProps = Omit<
  InputProps,
  "secureTextEntry" | "end" | "icon" | "hideLabel"
> & {
  /** The button's word while the text is hidden, e.g. "Show". */
  showLabel: string;
  /** And while it shows, e.g. "Hide". */
  hideLabel: string;
};

export function PasswordInput({ showLabel, hideLabel, ...props }: PasswordInputProps) {
  const [shown, setShown] = useState(false);
  // Emptied after a wrong try: the next one starts hidden.
  if (shown && props.value === "") setShown(false);
  const word = shown ? hideLabel : showLabel;
  return (
    <Input
      autoCapitalize="none"
      autoCorrect={false}
      {...props}
      secureTextEntry={!shown}
      end={
        <TextLink aria-label={`${word}, ${props.label}`} onPress={() => setShown(!shown)}>
          {word}
        </TextLink>
      }
    />
  );
}
