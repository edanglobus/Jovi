import { foundPart } from "@jovi/shared";
import { Text } from "react-native";

/** Words with the typed part in blue; `typed` undefined: plain words. */
export function FoundText({ text, typed }: { text: string; typed: string | undefined }) {
  const part = typed ? foundPart(text, typed) : null;
  if (!part) return text;
  return (
    <>
      {text.slice(0, part.start)}
      <Text className="font-[600] text-text-link">{text.slice(part.start, part.end)}</Text>
      {text.slice(part.end)}
    </>
  );
}
