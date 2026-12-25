// Web PhoneInput (B621): Input that writes a US number as 718-555-0142 while it is typed or pasted.
import { typedPhone } from "@jovi/shared";
import { Input, type InputProps } from "./Input";

export type PhoneInputProps = Omit<InputProps, "type" | "inputMode" | "onChange" | "value"> & {
  value: string;
  onValueChange: (value: string) => void;
};

const digitsIn = (text: string) => text.replace(/\D/g, "").length;

/** The place in `text` right after its first `count` digits. */
function placeAfterDigits(text: string, count: number): number {
  let place = 0;
  for (let left = count; left > 0 && place < text.length; place++) {
    if (/\d/.test(text.charAt(place))) left--;
  }
  return place;
}

/** Shapes the field's text; the caret stays after the same digit, so a change in the middle is safe. */
function shape(field: HTMLInputElement): string {
  const typed = field.value;
  const text = typedPhone(typed);
  if (text === typed) return text;
  const caret = field.selectionStart ?? typed.length;
  // A pasted country code goes away: count the digits after the caret, they all stay.
  const after = digitsIn(typed.slice(caret));
  // The field itself, before React draws: a later write would send the caret to the end.
  field.value = text;
  const place = after === 0 ? text.length : placeAfterDigits(text, digitsIn(text) - after);
  field.setSelectionRange(place, place);
  return text;
}

export function PhoneInput({ onValueChange, ...props }: PhoneInputProps) {
  return (
    <Input
      {...props}
      type="tel"
      inputMode="tel"
      onChange={(event) => onValueChange(shape(event.currentTarget))}
    />
  );
}
