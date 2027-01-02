// Phone DayNumbers (design/v4/servlex-look, Today): two or three numbers of the day in one low card, side
// by side; one under the other with large text.
import { type OtherAmount, turnedAmount } from "@jovi/shared";
import { useState } from "react";
import { Text, View } from "react-native";
import { useColors } from "../look";
import { useRoomy } from "../use-roomy";
import { Icon } from "./Icon";
import { DimmingPressable } from "./PressArea";

export type DayNumber = {
  label: string;
  value: string;
  /** Green: money that is theirs. */
  isTheirs?: boolean;
  /** A press turns it into this, and back. */
  other?: OtherAmount;
};

export type DayNumbersProps = { items: readonly DayNumber[] };

function One({ item, place }: { item: DayNumber; place: string }) {
  const roomy = useRoomy();
  const colors = useColors();
  const [isOther, setOther] = useState(false);
  const { label, value, spoken } = turnedAmount(item, isOther);
  const words = (
    <>
      <Text {...(roomy && ONE_LINE)} className={LABEL}>
        {label}
      </Text>
      <View className="flex-row items-center gap-1">
        <Text
          {...(roomy && ONE_LINE)}
          className={`shrink font-sans text-body font-[600] tabular-nums ${item.isTheirs ? "text-step-done-text" : "text-text-primary"}`}
        >
          {value}
        </Text>
        {spoken ? <Icon name="swap" size={13} color={colors.text.link} /> : null}
      </View>
    </>
  );
  if (!spoken) {
    return (
      <View accessible className={place}>
        {words}
      </View>
    );
  }
  return (
    <DimmingPressable
      role="button"
      accessibilityLabel={spoken}
      onPress={() => setOther(!isOther)}
      hitSlop={{ top: 10, bottom: 10 }}
      className={place}
    >
      {words}
    </DimmingPressable>
  );
}

/** Gets a little smaller before it is cut: "with tax" must stay readable. */
const ONE_LINE = { numberOfLines: 1, adjustsFontSizeToFit: true };
const LABEL = "font-sans text-body-small text-text-tertiary";

export function DayNumbers({ items }: DayNumbersProps) {
  const roomy = useRoomy();
  const line = roomy ? "border-s border-border-default" : "border-t border-border-default";
  const box = roomy ? "min-w-0 flex-1 px-3.5" : "flex-row flex-wrap justify-between gap-x-3 py-2";
  return (
    <View className={`rounded-sheet bg-bg-card ${roomy ? "flex-row py-2.5" : "flex-col px-3.5"}`}>
      {items.map((item, index) => (
        <One key={item.label} item={item} place={`${box} ${index > 0 ? line : "border-s-0"}`} />
      ))}
    </View>
  );
}
