// Web PasswordInput (design v4 login): Input with Show and Hide. Words, not an eye: no guessing.
import { useEffect, useId, useState } from "react";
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
  // Sent or failed, the text hides again: it never stays readable on the screen.
  useEffect(() => {
    const form = (document.getElementById(inputId) as HTMLInputElement | null)?.form;
    const hide = () => setShown(false);
    form?.addEventListener("submit", hide);
    return () => form?.removeEventListener("submit", hide);
  }, [inputId]);
  const word = shown ? hideLabel : showLabel;
  return (
    <Input
      autoCapitalize="none"
      spellCheck={false}
      {...props}
      id={inputId}
      type={shown ? "text" : "password"}
      end={
        <TextLink
          aria-controls={inputId}
          aria-label={`${word}, ${props.label}`}
          onClick={() => setShown(!shown)}
        >
          {word}
        </TextLink>
      }
    />
  );
}
