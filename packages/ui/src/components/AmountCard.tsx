// The one amount a phone money page is about: what it is, the amount, and one line about it.
import { Text } from "react-native";
import { Card } from "./Card";

export type AmountCardProps = {
  /** What the amount is ("You owe Chris"). Alone, it is the whole answer ("All settled"). */
  label: string;
  amount?: string | undefined;
  line?: string | undefined;
  /** Green: money that came to the reader. */
  isGain?: boolean;
};

export function AmountCard({ label, amount, line, isGain = false }: AmountCardProps) {
  return (
    // One stop for a screen reader.
    <Card accessible>
      <Text
        className={`font-sans ${amount ? "text-body-small text-text-tertiary" : "text-heading-2 text-text-primary"}`}
      >
        {label}
      </Text>
      {amount ? (
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          className={`font-sans text-display font-[600] tabular-nums ${isGain ? "text-status-success" : "text-text-primary"}`}
        >
          {amount}
        </Text>
      ) : null}
      {line ? <Text className="font-sans text-body-small text-text-tertiary">{line}</Text> : null}
    </Card>
  );
}
