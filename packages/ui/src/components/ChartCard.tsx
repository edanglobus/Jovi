// Phone ChartCard (design/v4/insights/phone-my-month.png): a card with a title in words and one chart.

import { type OtherAmount, turnedAmount } from "@jovi/shared";
import { type ReactNode, useState } from "react";
import { Text, View } from "react-native";
import { useNewGroups } from "../group-look";
import { useColors } from "../look";
import { LINE_SHADOW } from "../shadows";
import { Icon } from "./Icon";
import { DimmingPressable } from "./PressArea";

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
  /** A press on the big amount turns it, and the topic, into this, and back. */
  other?: OtherAmount | undefined;
  children?: ReactNode;
};

const TITLE = "font-sans text-title leading-[26px] text-text-primary";
const AMOUNT =
  "font-sans text-[48px] leading-[56px] font-[600] tracking-[-0.03em] tabular-nums text-text-primary";
/** The Servlex look: as the amount of an AmountCard, and the words under it are quiet. */
const NEW_AMOUNT =
  "font-sans text-[34px] leading-[41px] font-[700] tracking-[-0.02em] tabular-nums text-text-primary";
const LINE = "mt-1 font-sans text-body font-[500] text-text-primary";
const NEW_LINE = "font-sans text-body-small text-text-tertiary";

function Head({ title, topic, line, tint, amount, other }: Omit<ChartCardProps, "children">) {
  const colors = useColors();
  const isNew = useNewGroups();
  const isAmount = tint && amount;
  const bigAmount = isNew ? NEW_AMOUNT : AMOUNT;
  const [isOther, setOther] = useState(false);
  const shown = turnedAmount({ label: topic ?? "", value: title, line, other }, isOther);
  const words = (
    <Text
      role="heading"
      // A big amount shrinks to its one line; a sentence wraps.
      {...(isAmount && { adjustsFontSizeToFit: true, numberOfLines: 1 })}
      className={isAmount ? `${bigAmount} shrink` : TITLE}
    >
      {shown.value}
    </Text>
  );
  return (
    <View>
      {shown.label ? (
        <Text
          className={`font-sans text-text-secondary ${tint && !isNew ? "text-body" : "text-body-small font-[500]"}`}
        >
          {shown.label}
        </Text>
      ) : null}
      {shown.spoken ? (
        <DimmingPressable
          role="button"
          accessibilityLabel={shown.spoken}
          onPress={() => setOther(!isOther)}
          className="max-w-full flex-row items-center gap-2 self-start"
        >
          {words}
          <Icon name="swap" size={18} color={colors.text.link} />
        </DimmingPressable>
      ) : (
        words
      )}
      {shown.line ? <Text className={isNew && tint ? NEW_LINE : LINE}>{shown.line}</Text> : null}
    </View>
  );
}

export function ChartCard({ tint = false, amount = true, children, ...head }: ChartCardProps) {
  const isNew = useNewGroups();
  if (isNew && tint) {
    return (
      <View className="overflow-hidden rounded-sheet bg-bg-card">
        <View className="px-4 pt-4 pb-4">
          <Head {...head} tint amount={amount} />
        </View>
        {children}
      </View>
    );
  }
  if (isNew) {
    return (
      <View className="gap-4 rounded-sheet bg-bg-card p-4">
        <Head {...head} />
        {children}
      </View>
    );
  }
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
      className="gap-4 rounded-phone-card border border-border-default bg-bg-card p-5"
    >
      <Head {...head} />
      {children}
    </View>
  );
}
