// Phone ChoicePair (design/v4/new-job-any-order/phone.png): two small choices side by side, the last row of a
// GroupCard ("I'll do it", "Decide later"). Large text puts them under each other.
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { useColors } from "../look";
import { Icon } from "./Icon";

export type ChoicePairProps = {
  /** Read aloud for the two together. */
  label: string;
  choices: readonly { value: string; label: string; picked: boolean }[];
  onPick: (value: string) => void;
};

export function ChoicePair({ label, choices, onPick }: ChoicePairProps) {
  return (
    <View role="group" aria-label={label} className="flex-row flex-wrap">
      {choices.map((choice, index) => (
        <Half
          key={choice.value}
          label={choice.label}
          picked={choice.picked}
          isFirst={index === 0}
          onPress={() => onPick(choice.value)}
        />
      ))}
    </View>
  );
}

type HalfProps = { label: string; picked: boolean; isFirst: boolean; onPress: () => void };

function Half({ label, picked, isFirst, onPress }: HalfProps) {
  const colors = useColors();
  const [pressed, setPressed] = useState(false);
  const back = pressed ? "bg-bg-selected" : picked ? "bg-status-info-bg" : "bg-transparent";
  return (
    <Pressable
      role="checkbox"
      aria-checked={picked}
      aria-label={label}
      onPress={onPress}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      className={`min-h-12 grow basis-32 flex-row items-center justify-center gap-2 px-4 py-2 ${back} ${isFirst ? "" : "border-s border-border-default"}`}
    >
      {picked ? (
        <View aria-hidden>
          <Icon name="check" color={colors.text.link} />
        </View>
      ) : null}
      <Text
        className={`shrink font-sans text-label font-[500] ${picked ? "text-text-link" : "text-text-secondary"}`}
      >
        {label}
      </Text>
    </Pressable>
  );
}
