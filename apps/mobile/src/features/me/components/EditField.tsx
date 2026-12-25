import { Input, type InputProps } from "@jovi/ui";
import { PasswordField } from "../../auth";
import type { EditFieldView } from "../edit-form";

type Props<Key extends string> = {
  field: EditFieldView<Key> | undefined;
  onType: (key: Key, value: string) => void;
};

const partsOf = <Key extends string>(field: EditFieldView<Key>, onType: Props<Key>["onType"]) => ({
  label: field.label,
  value: field.value,
  onChangeText: (value: string) => onType(field.key, value),
  ...(field.hint && { hint: field.hint }),
  ...(field.error && { error: field.error }),
});

/** A login field of one of Account's edit forms (B278). */
export function EditField<Key extends string>({
  field,
  onType,
  ...input
}: Props<Key> & Omit<InputProps, "label">) {
  if (!field) return null;
  return (
    <Input
      autoCapitalize="none"
      autoCorrect={false}
      autoFocus
      returnKeyType="next"
      ltr
      {...input}
      {...partsOf(field, onType)}
    />
  );
}

/** Its password, by default the current one, as the last field: the keyboard's button sends. */
export function EditPassword<Key extends string>({
  field,
  onType,
  ...input
}: Props<Key> & Omit<Parameters<typeof PasswordField>[0], "label">) {
  if (!field) return null;
  return (
    <PasswordField
      textContentType="password"
      autoComplete="current-password"
      returnKeyType="done"
      {...input}
      {...partsOf(field, onType)}
    />
  );
}
