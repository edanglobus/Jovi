// Phone FormNote (design/v4/login): one line in a form that belongs to no single field.
import { Text } from "react-native";

export type FormNoteProps = {
  /** `error` is red and read out at once. */
  tone?: "neutral" | "error";
  children: string;
};

export function FormNote({ tone = "neutral", children }: FormNoteProps) {
  return tone === "error" ? (
    <Text
      role="alert"
      aria-live="polite"
      className="font-sans text-body-small font-[500] text-status-danger"
    >
      {children}
    </Text>
  ) : (
    <Text className="font-sans text-body-small text-text-tertiary">{children}</Text>
  );
}
