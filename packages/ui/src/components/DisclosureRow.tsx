// Phone DisclosureRow (design/v4/v0-release/phone-help.png): a question in a GroupCard; a press shows
// its answer under it and turns the chevron.
import { useState } from "react";
import { I18nManager, Pressable, Text, View } from "react-native";
import { useNewGroups } from "../group-look";
import { useColors } from "../look";
import { Icon } from "./Icon";

export type DisclosureRowProps = {
  question: string;
  answer: string;
};

export function DisclosureRow({ question, answer }: DisclosureRowProps) {
  const colors = useColors();
  const weight = useNewGroups() ? "font-[600]" : "font-[500]";
  const [open, setOpen] = useState(false);
  const [pressed, setPressed] = useState(false);
  // The chevron points to the start in right-to-left, so it turns the other way to point down.
  const turn = I18nManager.isRTL ? "-90deg" : "90deg";
  return (
    <View>
      <Pressable
        role="button"
        aria-expanded={open}
        onPress={() => setOpen(!open)}
        onPressIn={() => setPressed(true)}
        onPressOut={() => setPressed(false)}
        className={`min-h-12 flex-row items-center gap-3 px-4 py-[11px] ${pressed ? "bg-bg-selected" : "bg-transparent"}`}
      >
        <Text className={`min-w-0 flex-1 font-sans text-body ${weight} text-text-primary`}>
          {question}
        </Text>
        <View aria-hidden style={{ transform: [{ rotate: open ? turn : "0deg" }] }}>
          <Icon name="chevron-forward" color={colors.fg.icon} />
        </View>
      </Pressable>
      {open ? (
        <Text className="pe-12 pb-4 ps-4 font-sans text-body-small text-text-secondary">
          {answer}
        </Text>
      ) : null}
    </View>
  );
}
