// Phone FormNote (design/v4/login): one line in a form that belongs to no single field.
import { Text } from "react-native";
import { useAnnounce } from "../use-announce";

export type FormNoteProps = {
  /** `error` is red and read out at once. */
  tone?: "neutral" | "error";
  /** Reads a neutral line out too, when it is the answer to a press ("Sent"). */
  announce?: boolean;
  children: string;
};

export function FormNote({ tone = "neutral", announce = false, children }: FormNoteProps) {
  useAnnounce(tone === "error" || announce ? children : undefined);
  return tone === "error" ? (
    <Text
      role="alert"
      aria-live="polite"
      className="font-sans text-body-small font-[500] text-status-danger"
    >
      {children}
    </Text>
  ) : (
    <Text
      role={announce ? "status" : undefined}
      aria-live={announce ? "polite" : undefined}
      className="font-sans text-body-small text-text-tertiary"
    >
      {children}
    </Text>
  );
}
