// Phone PhoneInput (B621): Input that writes a US number as 718-555-0142 while it is typed or pasted.
import { typedPhone } from "@jovi/shared";
import { Input, type InputProps } from "./Input";

export type PhoneInputProps = Omit<InputProps, "keyboardType" | "ltr" | "onChangeText"> & {
  onChangeText: (value: string) => void;
};

export function PhoneInput({ onChangeText, ...props }: PhoneInputProps) {
  return (
    <Input
      {...props}
      keyboardType="phone-pad"
      ltr
      onChangeText={(text) => onChangeText(typedPhone(text))}
    />
  );
}
