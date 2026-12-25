// Phone MoneyLines (design/v4/ux-review/phone-close-job.png): a few amounts with what each one is,
// and a calm line that explains them. Money that comes to the reader is green.
import { Text, View } from "react-native";

export type MoneyLine = {
  key: string;
  label: string;
  amount: string;
  /** `quiet`: smaller, for what adds up to the line after it. */
  look?: "neutral" | "positive" | "quiet";
};

export type MoneyLinesProps = {
  lines: readonly MoneyLine[];
  note?: string;
};

export function MoneyLines({ lines, note }: MoneyLinesProps) {
  return (
    <View className="gap-3">
      {lines.map(({ key, label, amount, look }) => (
        // One stop for a screen reader. Large text puts the amount under its words.
        <View
          key={key}
          accessible
          className="flex-row flex-wrap items-baseline justify-between gap-x-4"
        >
          <Text
            className={`font-sans text-body ${look === "quiet" ? "text-text-secondary" : "text-text-primary"}`}
          >
            {label}
          </Text>
          <Text
            className={`font-sans tabular-nums ${look === "quiet" ? "text-body" : "text-heading-2"} ${look === "positive" ? "text-status-success" : "text-text-primary"}`}
          >
            {amount}
          </Text>
        </View>
      ))}
      {note ? <Text className="font-sans text-body-small text-text-tertiary">{note}</Text> : null}
    </View>
  );
}
