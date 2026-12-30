// The one amount a phone money page is about: what it is, the amount, and one line about it.
import { Text, View } from "react-native";
import { Card } from "./Card";

export type AmountCardProps = {
  /** What the amount is ("You owe Chris"). Alone, it is the whole answer ("All settled"). */
  label: string;
  amount?: string | undefined;
  line?: string | undefined;
  /** Green: money that came to the reader. */
  isGain?: boolean;
  /** The page's title says `label` already: the amount alone, large, on the page. */
  isOnPage?: boolean;
};

export function AmountCard({
  label,
  amount,
  line,
  isGain = false,
  isOnPage = false,
}: AmountCardProps) {
  if (isOnPage) {
    return (
      <View accessible aria-label={[label, amount].filter(Boolean).join(", ")} className="px-1">
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          className="font-sans text-[52px] leading-[60px] font-[700] tabular-nums text-text-primary"
        >
          {amount}
        </Text>
      </View>
    );
  }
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
