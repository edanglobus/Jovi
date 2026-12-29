// Phone PageSection (design/v4/onboarding/phone-me.png): gray words over a card.
import type { ReactNode } from "react";
import { Text, View } from "react-native";
import { useWordsBack } from "../on-picture";

export type PageSectionProps = {
  title: string;
  /** A GroupCard, and what belongs to it. */
  children: ReactNode;
};

export function PageSection({ title, children }: PageSectionProps) {
  const back = useWordsBack();
  return (
    <View className="gap-2">
      {/* A little room at the sides: it lines up with the words of the cards. */}
      <View className="self-start px-1">
        <Text
          role="heading"
          style={back}
          className="font-sans text-label font-[500] text-text-tertiary"
        >
          {title}
        </Text>
      </View>
      {children}
    </View>
  );
}
