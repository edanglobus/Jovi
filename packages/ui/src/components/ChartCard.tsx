// Phone ChartCard (design/v4/insights/phone-my-month.png): a card with a title in words and one chart.
import type { ReactNode } from "react";
import { Text, View } from "react-native";
import { LINE_SHADOW } from "../shadows";

export type ChartCardProps = {
  title: string;
  /** A small line above the title: what the card is about, when the title says what it shows. */
  topic?: string | undefined;
  /** Under the title, in words. */
  line?: string | undefined;
  /** The page's one blue card. Its children reach the edges. */
  tint?: boolean;
  /** The tinted card's title is a big amount; off, it is a sentence. */
  amount?: boolean;
  children?: ReactNode;
};

const TITLE = "font-sans text-title leading-[26px] text-text-primary";
const AMOUNT =
  "font-sans text-[48px] leading-[56px] font-[600] tracking-[-0.03em] tabular-nums text-text-primary";

function Head({ title, topic, line, tint, amount }: Omit<ChartCardProps, "children">) {
  const isAmount = tint && amount;
  return (
    <View>
      {topic ? (
        <Text
          className={`font-sans text-text-secondary ${tint ? "text-body" : "text-body-small font-[500]"}`}
        >
          {topic}
        </Text>
      ) : null}
      <Text
        role="heading"
        // A big amount shrinks to its one line; a sentence wraps.
        {...(isAmount && { adjustsFontSizeToFit: true, numberOfLines: 1 })}
        className={isAmount ? AMOUNT : TITLE}
      >
        {title}
      </Text>
      {line ? (
        <Text className="mt-1 font-sans text-body font-[500] text-text-primary">{line}</Text>
      ) : null}
    </View>
  );
}

export function ChartCard({ tint = false, amount = true, children, ...head }: ChartCardProps) {
  if (tint) {
    return (
      <View className="overflow-hidden rounded-phone-card border border-chart-busy-2 bg-chart-card-tint">
        <View className="px-5 pt-5 pb-4">
          <Head {...head} tint amount={amount} />
        </View>
        {children}
      </View>
    );
  }
  return (
    <View
      style={LINE_SHADOW}
      className="gap-4 rounded-phone-card border border-border-default bg-bg-surface p-5"
    >
      <Head {...head} />
      {children}
    </View>
  );
}
