// Web PasswordInput (design v4 login): Input with Show and Hide. Words, not an eye: no guessing.
import { useId, useState } from "react";
import { Input, type InputProps } from "./Input";
import { TextLink } from "./TextLink";

export type PasswordInputProps = Omit<InputProps, "type" | "end" | "icon" | "hideLabel"> & {
  /** The button's word while the text is hidden, e.g. "Show". */
  showLabel: string;
  /** And while it shows, e.g. "Hide". */
  hideLabel: string;
};

export function PasswordInput({ showLabel, hideLabel, id, ...props }: PasswordInputProps) {
  const ownId = useId();
  const inputId = id ?? ownId;
  const [shown, setShown] = useState(false);
  return (
    <Input
      autoCapitalize="none"
      spellCheck={false}
      {...props}
      id={inputId}
      type={shown ? "text" : "password"}
      end={
        <TextLink aria-controls={inputId} onClick={() => setShown(!shown)}>
          {shown ? hideLabel : showLabel}
        </TextLink>
      }
    />
  );
}
