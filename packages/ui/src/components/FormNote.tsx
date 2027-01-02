// Phone FormNote (design/v4/login): one line in a form that belongs to no single field.
import { lineMark } from "@jovi/shared";
import { Text } from "react-native";
import { useWordsBack } from "../on-picture";
import { useAnnounce } from "../use-announce";

export type FormNoteProps = {
  /** `error` is red and read out at once. */
  tone?: "neutral" | "error";
  /** Reads a neutral line out too, when it is the answer to a press ("Sent"). */
  announce?: boolean;
  /** `center`: the line under a button. */
  align?: "start" | "center";
  /** The first words, darker: the part that matters most. */
  lead?: string | undefined;
  children: string;
};

export function FormNote({
  tone = "neutral",
  announce = false,
  align = "start",
  lead,
  children,
}: FormNoteProps) {
  useAnnounce(tone === "error" || announce ? children : undefined, tone === "neutral");
  const back = useWordsBack();
  const side = align === "center" ? " text-center" : "";
  return tone === "error" ? (
    <Text
      role="alert"
      aria-live="polite"
      style={back}
      className={`font-sans text-body-small font-[500] text-status-danger${side}`}
    >
      {children}
    </Text>
  ) : (
    <Text
      role={announce ? "status" : undefined}
      aria-live={announce ? "polite" : undefined}
      style={back}
      className={`font-sans text-body-small text-text-tertiary${side}`}
    >
      {lead ? (
        <Text className="font-[600] text-text-primary">{`${lineMark(lead)}${lead}`}</Text>
      ) : null}
      {children}
    </Text>
  );
}
