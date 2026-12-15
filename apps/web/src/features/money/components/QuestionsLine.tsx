import type { CSSProperties } from "react";
import { muted, text } from "../../ui";
import { questionsLine } from "../questions";

const link: CSSProperties = {
  ...text("subhead"),
  ...muted,
  padding: 0,
  border: "none",
  background: "none",
  cursor: "pointer",
  textAlign: "start",
  marginBlockEnd: "var(--space-lg)",
};

/** "1 question from a technician" under the header (design); opens the questions drawer. */
export function QuestionsLine({
  count,
  more,
  onPress,
}: {
  count: number;
  more: boolean;
  onPress: () => void;
}) {
  const words = questionsLine(count, more);
  if (words === null) return null;
  return (
    <button type="button" onClick={onPress} style={link}>
      {words}
    </button>
  );
}
